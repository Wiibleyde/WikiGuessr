import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { getPrisma } from "@wikiguessr/db/client";
import type {
    CoopEvent,
    CoopGuessResponse,
    CoopJoinResponse,
    CoopLobbyState,
} from "@wikiguessr/shared/coop";
import type { MaskedArticle } from "@wikiguessr/shared/game";
import { app } from "#api/app";
import { COOP_RETENTION_MS, purgeStaleLobbies } from "#api/services/coop";
import {
    cleanupUsers,
    createUser,
    isDatabaseReachable,
    send,
    type TestUser,
} from "./helpers";

const connected = await isDatabaseReachable();

interface SocketClient {
    events: CoopEvent[];
    /** Resolves once the server answered a ping: the socket is subscribed to its lobby. */
    ready: Promise<void>;
    waitFor(type: CoopEvent["type"]): Promise<CoopEvent>;
    closed: Promise<{ code: number; reason: string }>;
}

const createdCodes: string[] = [];

async function createLobby(
    displayName: string,
    headers: Record<string, string> = {},
) {
    const response = await send<CoopJoinResponse>(
        "POST",
        "/api/coop",
        { displayName },
        headers,
    );
    expect(response.status).toBe(200);
    createdCodes.push(response.body.code);
    return response.body;
}

function join(
    code: string,
    displayName: string,
    headers: Record<string, string> = {},
) {
    return send<CoopJoinResponse>(
        "POST",
        "/api/coop/join",
        { code, displayName },
        headers,
    );
}

function act<T = { success: true }>(
    code: string,
    action: string,
    body: Record<string, unknown>,
) {
    return send<T>("POST", `/api/coop/${code}/${action}`, body);
}

function lobbyState(code: string) {
    return send<CoopLobbyState>("GET", `/api/coop/${code}`);
}

describe.skipIf(!connected)("co-op lobbies", () => {
    let port: number;

    function connect(code: string, token: string): SocketClient {
        const socket = new WebSocket(
            `ws://localhost:${port}/api/coop/${code}/ws?token=${encodeURIComponent(token)}`,
        );
        const events: CoopEvent[] = [];
        const waiters = new Set<() => void>();
        const ready = Promise.withResolvers<void>();
        socket.addEventListener("open", () => socket.send("ping"));
        socket.addEventListener("message", (message) => {
            const text = String(message.data);
            if (text === "pong") ready.resolve();
            else events.push(JSON.parse(text) as CoopEvent);
            for (const wake of waiters) wake();
        });
        const closed = Promise.withResolvers<{
            code: number;
            reason: string;
        }>();
        socket.addEventListener("close", (event) =>
            closed.resolve({ code: event.code, reason: event.reason }),
        );
        return {
            events,
            ready: ready.promise,
            closed: closed.promise,
            waitFor(type) {
                const { promise, resolve } = Promise.withResolvers<CoopEvent>();
                const check = (): void => {
                    const found = events.find((event) => event.type === type);
                    if (!found) return;
                    waiters.delete(check);
                    resolve(found);
                };
                waiters.add(check);
                check();
                return promise;
            },
        };
    }

    async function opened(code: string, token: string): Promise<SocketClient> {
        const client = connect(code, token);
        await client.ready;
        return client;
    }

    beforeAll(() => {
        app.listen({ hostname: "localhost", port: 0 });
        const listening = app.server?.port;
        if (listening === undefined)
            throw new Error("the test server did not start");
        port = listening;
    });

    afterAll(async () => {
        await app.stop(true);
        await getPrisma().coopLobby.deleteMany({
            where: { code: { in: createdCodes } },
        });
        await cleanupUsers();
    });

    test("create and join validate their input", async () => {
        expect(
            (await send("POST", "/api/coop", { displayName: "  " })).status,
        ).toBe(400);
        expect(
            (await send("POST", "/api/coop", { displayName: "x".repeat(31) }))
                .status,
        ).toBe(400);
        expect((await join("abc", "Bob")).status).toBe(400);
        const missing = await join("ZZZZZ9", "Bob");
        expect(missing).toMatchObject({
            status: 404,
            body: { error: "Lobby introuvable" },
        });
        expect((await lobbyState("ZZZZZ9")).status).toBe(404);
    });

    test("a lobby seats four players with distinct names, accounts from the session", async () => {
        const dana: TestUser = await createUser("dana");
        const leader = await createLobby("Leader");
        expect(leader).toMatchObject({ isLeader: true });
        expect(leader.code).toMatch(/^[A-Z2-9]{6}$/);

        const taken = await join(leader.code, "leader");
        expect(taken.status).toBe(409);

        const signedIn = await join(
            leader.code.toLowerCase(),
            "Dana",
            dana.headers,
        );
        expect(signedIn.body.isLeader).toBe(false);
        const seat = await getPrisma().coopPlayer.findUniqueOrThrow({
            where: { id: signedIn.body.playerId },
        });
        expect(seat.userId).toBe(dana.id);
        // The same account opening the lobby again gets its seat back.
        const again = await join(leader.code, "Autre nom", dana.headers);
        expect(again.body).toEqual(signedIn.body);

        expect((await join(leader.code, "Trois")).status).toBe(200);
        expect((await join(leader.code, "Quatre")).status).toBe(200);
        expect(await join(leader.code, "Cinq")).toMatchObject({
            status: 400,
            body: { error: "Le lobby est plein" },
        });
    });

    test("the lobby socket refuses strangers with close codes", async () => {
        const lobby = await createLobby("Hôte");
        const other = await createLobby("Ailleurs");
        expect(await connect(lobby.code, "not-a-token").closed).toMatchObject({
            code: 4401,
        });
        expect(
            await connect(lobby.code, other.playerToken).closed,
        ).toMatchObject({
            code: 4401,
        });
        expect(await connect("ZZZZZ9", lobby.playerToken).closed).toMatchObject(
            {
                code: 4404,
            },
        );
    });

    test("a whole game: start, guesses, victory, restart, abandon, departures", async () => {
        const alice = await createLobby("Alice");
        const code = alice.code;
        const aliceSocket = await opened(code, alice.playerToken);

        const bob = (await join(code, "Bob")).body;
        expect((await aliceSocket.waitFor("player_joined")).payload).toEqual({
            playerId: bob.playerId,
            displayName: "Bob",
        });
        const bobSocket = await opened(code, bob.playerToken);

        // Only the leader starts, once.
        expect(
            (await act(code, "start", { playerToken: bob.playerToken })).status,
        ).toBe(403);
        const started = await act<{ article: MaskedArticle }>(code, "start", {
            playerToken: alice.playerToken,
        });
        expect(started.status).toBe(200);
        expect(JSON.stringify(started.body)).not.toContain("Blanc");
        const startedEvent = await bobSocket.waitFor("game_started");
        expect(startedEvent.payload).toEqual(started.body);
        expect(
            (await act(code, "start", { playerToken: alice.playerToken }))
                .status,
        ).toBe(400);

        // A guess is broadcast to the whole lobby; the same word again is not.
        const blanc = await act<CoopGuessResponse>(code, "guess", {
            playerToken: bob.playerToken,
            word: "BLANC",
        });
        expect(blanc.body).toMatchObject({ known: true, won: false });
        expect(blanc.body.guess).toMatchObject({
            word: "blanc",
            found: true,
            match: "exact",
            player: { id: bob.playerId, displayName: "Bob" },
        });
        const broadcast = await aliceSocket.waitFor("guess_result");
        expect(broadcast.payload as unknown).toEqual({
            guess: blanc.body.guess,
        });

        const repeat = await act<CoopGuessResponse>(code, "guess", {
            playerToken: alice.playerToken,
            word: "blanc",
        });
        expect(repeat.body).toEqual({
            known: true,
            guess: blanc.body.guess,
            won: false,
        });

        const outsider = await createLobby("Intrus");
        expect(
            (
                await act(code, "guess", {
                    playerToken: outsider.playerToken,
                    word: "mont",
                })
            ).status,
        ).toBe(404);

        // The last title word wins the game for everyone.
        const mont = await act<CoopGuessResponse>(code, "guess", {
            playerToken: alice.playerToken,
            word: "mont",
        });
        expect(mont.body.won).toBe(true);
        const won = await bobSocket.waitFor("game_won");
        expect(won.payload).toMatchObject({ totalGuesses: 2, playerCount: 2 });
        expect(
            aliceSocket.events.filter((e) => e.type === "guess_result"),
        ).toHaveLength(2);

        const finished = await lobbyState(code);
        expect(finished.body.lobby.status).toBe("finished");
        expect(finished.body.guesses.map((g) => g.word)).toEqual([
            "mont",
            "blanc",
        ]);
        expect(finished.body.players.map((p) => p.guessCount)).toEqual([1, 1]);
        expect(finished.body.revealAll).toContainEqual({
            section: 0,
            part: "title",
            wordIndex: 1,
            display: "Blanc",
        });
        expect(
            (
                await act(code, "guess", {
                    playerToken: bob.playerToken,
                    word: "alpes",
                })
            ).status,
        ).toBe(400);

        // Restart: back to the waiting room, guesses cleared.
        expect(
            (await act(code, "restart", { playerToken: bob.playerToken }))
                .status,
        ).toBe(403);
        expect(
            (await act(code, "restart", { playerToken: alice.playerToken }))
                .status,
        ).toBe(200);
        await bobSocket.waitFor("game_reset");
        const waiting = await lobbyState(code);
        expect(waiting.body).toMatchObject({
            lobby: { status: "waiting" },
            guesses: [],
            article: null,
        });
        expect(waiting.body.revealAll).toBeUndefined();

        // Abandon reveals the article.
        expect(
            (await act(code, "abandon", { playerToken: alice.playerToken }))
                .status,
        ).toBe(400);
        await act(code, "start", { playerToken: alice.playerToken });
        expect(
            (await act(code, "abandon", { playerToken: alice.playerToken }))
                .status,
        ).toBe(200);
        const abandoned = await bobSocket.waitFor("game_abandoned");
        const abandonedState = await lobbyState(code);
        expect(abandonedState.body.lobby.status).toBe("abandoned");
        expect(abandoned.payload as unknown).toEqual({
            positions: abandonedState.body.revealAll,
        });
        expect(abandonedState.body.revealAll?.length).toBe(
            abandonedState.body.article?.totalWords,
        );

        // The leader leaves: Bob leads, and Alice's socket is closed.
        expect(
            (await act(code, "leave", { playerToken: alice.playerToken }))
                .status,
        ).toBe(200);
        expect((await aliceSocket.closed).code).toBe(4000);
        expect((await bobSocket.waitFor("player_left")).payload).toEqual({
            playerId: alice.playerId,
            displayName: "Alice",
        });
        expect((await bobSocket.waitFor("leader_changed")).payload).toEqual({
            newLeaderId: bob.playerId,
            displayName: "Bob",
        });
        const afterLeave = await lobbyState(code);
        expect(afterLeave.body.players).toEqual([
            {
                id: bob.playerId,
                displayName: "Bob",
                isLeader: true,
                guessCount: 0,
            },
        ]);

        // The last player out deletes the lobby.
        expect(
            (await act(code, "leave", { playerToken: bob.playerToken })).status,
        ).toBe(200);
        expect((await bobSocket.closed).code).toBe(4000);
        expect((await lobbyState(code)).status).toBe(404);
    });

    test("the purge deletes lobbies idle for 48 hours only", async () => {
        const stale = await createLobby("Ancien");
        const fresh = await createLobby("Récent");
        const prisma = getPrisma();
        const longAgo = new Date(Date.now() - COOP_RETENTION_MS - 60_000);
        await prisma.coopLobby.update({
            where: { code: stale.code },
            data: { updatedAt: longAgo, createdAt: longAgo },
        });
        await prisma.coopPlayer.updateMany({
            where: { lobby: { code: stale.code } },
            data: { joinedAt: longAgo },
        });

        expect(await purgeStaleLobbies()).toBeGreaterThanOrEqual(1);
        expect((await lobbyState(stale.code)).status).toBe(404);
        expect((await lobbyState(fresh.code)).status).toBe(200);
    });
});
