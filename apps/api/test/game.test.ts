import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { MIN_GUESSES_FOR_HINT } from "@wikiguessr/shared/constants";
import type {
    CompleteGameResponse,
    GameCache,
    GameStateResponse,
    GuessResult,
    HintResponse,
    MaskedArticle,
    RevealResponse,
    StoredGuess,
} from "@wikiguessr/shared/game";
import sharp from "sharp";
import { gameDayKey } from "#api/services/game-day";
import { signHint, verifyHint } from "#api/services/hint-signature";
import {
    call,
    cleanupDailyPages,
    cleanupUsers,
    createDailyPage,
    createUser,
    isDatabaseReachable,
    randomIp,
    send,
    type TestUser,
    travelBack,
    travelTo,
} from "./helpers";

const connected = await isDatabaseReachable();

const TODAY = "2099-03-10";
const YESTERDAY = "2099-03-09";
const TITLE_WORDS = ["tour", "eiffel"];

function guesses(count: number): StoredGuess[] {
    return Array.from({ length: count }, (_, i) => ({
        word: `mot${i}`,
        found: false,
        match: null,
        occurrences: 0,
        temperature: null,
    }));
}

function cacheWith(count: number, saved = false): GameCache {
    return { guesses: guesses(count), revealed: {}, hints: {}, saved };
}

describe.skipIf(!connected)("daily game", () => {
    let imageServer: ReturnType<typeof Bun.serve>;
    let alice: TestUser;
    let bob: TestUser;

    beforeAll(async () => {
        const png = await sharp({
            create: {
                width: 64,
                height: 48,
                channels: 3,
                background: "#3366cc",
            },
        })
            .png()
            .toBuffer();
        imageServer = Bun.serve({
            port: 0,
            fetch: () =>
                new Response(png, { headers: { "content-type": "image/png" } }),
        });
        travelTo(TODAY);
        await createDailyPage({
            dayKey: TODAY,
            images: [`http://localhost:${imageServer.port}/hint.png`],
        });
        await createDailyPage({ dayKey: YESTERDAY, title: "Arc de triomphe" });
        alice = await createUser("alice");
        bob = await createUser("bob");
    });

    afterAll(async () => {
        await cleanupUsers();
        await cleanupDailyPages();
        travelBack();
        await imageServer.stop(true);
    });

    test("the game day follows the game timezone", () => {
        expect(gameDayKey()).toBe(TODAY);
        // 23:30 UTC on March 10 is already March 11 in Paris.
        expect(
            gameDayKey(new Date("2099-03-10T23:30:00Z"), "Europe/Paris"),
        ).toBe("2099-03-11");
    });

    test("GET /game returns the masked article of the day, never its words", async () => {
        const response = await call("/api/game");
        expect(response.status).toBe(200);
        expect(response.headers.get("cache-control")).toContain("no-store");
        const text = await response.text();
        expect(text).not.toContain("Eiffel");
        expect(text).not.toContain("tour");
        const article = JSON.parse(text) as MaskedArticle;
        expect(article.date).toBe(TODAY);
        expect(article.imageCount).toBe(1);
        expect(article.sections).toHaveLength(2);
        expect(
            article.sections[0]?.titleTokens.filter((t) => t.type === "word"),
        ).toHaveLength(2);
    });

    test("POST /game/guess reveals every slot of a found word", async () => {
        const { status, body } = await send<GuessResult>(
            "POST",
            "/api/game/guess",
            {
                word: "EIFFEL",
            },
        );
        expect(status).toBe(200);
        expect(body.found).toBe(true);
        expect(body.word).toBe("eiffel");
        expect(body.serverDate).toBe(TODAY);
        expect(body.positions).toContainEqual({
            section: 0,
            part: "title",
            wordIndex: 1,
            display: "Eiffel",
        });
        expect(body.occurrences).toBe(body.positions.length);
    });

    test("POST /game/guess rejects an empty or oversized word", async () => {
        const empty = await send<{ error: string }>("POST", "/api/game/guess", {
            word: "  ",
        });
        expect(empty.status).toBe(400);
        expect(empty.body.error).toBe("Mot manquant");
        const long = await send("POST", "/api/game/guess", {
            word: "a".repeat(101),
        });
        expect(long.status).toBe(400);
        const missing = await send<{ error: string }>(
            "POST",
            "/api/game/guess",
            {},
        );
        expect(missing.status).toBe(400);
        expect(typeof missing.body.error).toBe("string");
    });

    test("POST /game/guess is rate-limited per client address", async () => {
        const headers = { "x-forwarded-for": `203.0.113.9, ${randomIp()}` };
        const other = { "x-forwarded-for": randomIp() };
        for (let i = 0; i < 30; i++) {
            const { status } = await send(
                "POST",
                "/api/game/guess",
                { word: "fer" },
                headers,
            );
            expect(status).toBe(200);
        }
        const limited = await send<{ error: string }>(
            "POST",
            "/api/game/guess",
            { word: "fer" },
            headers,
        );
        expect(limited.status).toBe(429);
        expect(
            Number(limited.headers.get("retry-after")),
        ).toBeGreaterThanOrEqual(1);
        // The left-most entry is client-controlled: only the right-most one names the bucket.
        expect(
            (await send("POST", "/api/game/guess", { word: "fer" }, other))
                .status,
        ).toBe(200);
    });

    test("signed-in routes answer 401 without a session", async () => {
        for (const [method, path, body] of [
            ["GET", "/api/game/state", undefined],
            ["POST", "/api/game/state", cacheWith(1)],
            [
                "POST",
                "/api/game/complete",
                { guessCount: 2, guessedWords: TITLE_WORDS, hintsUsed: 0 },
            ],
            ["GET", "/api/profile/stats", undefined],
        ] as const) {
            const { status, body: error } = await send(method, path, body);
            expect(status).toBe(401);
            expect(error).toEqual({ error: "Non authentifié" });
        }
    });

    test("GET/POST /game/state round-trips the player's cache", async () => {
        const empty = await send<GameStateResponse>(
            "GET",
            "/api/game/state",
            undefined,
            alice.headers,
        );
        expect(empty.status).toBe(200);
        expect(empty.body.state).toBeNull();

        const cache: GameCache = {
            guesses: [
                {
                    word: "eiffel",
                    found: true,
                    match: "exact",
                    occurrences: 2,
                    temperature: 100,
                },
            ],
            revealed: { "0:title:1": "Eiffel" },
            hints: { "0:title:0": { word: "batiment", score: 0.6 } },
            saved: false,
            revealedImages: [],
        };
        const saved = await send(
            "POST",
            "/api/game/state",
            cache,
            alice.headers,
        );
        expect(saved).toMatchObject({ status: 200, body: { success: true } });

        const read = await send<GameStateResponse>(
            "GET",
            "/api/game/state",
            undefined,
            alice.headers,
        );
        expect(read.body.state).toEqual(cache);
        const others = await send<GameStateResponse>(
            "GET",
            "/api/game/state",
            undefined,
            bob.headers,
        );
        expect(others.body.state).toBeNull();
    });

    test("POST /game/state refuses a malformed cache", async () => {
        const { status } = await send(
            "POST",
            "/api/game/state",
            { guesses: "nope", revealed: {}, hints: {} },
            alice.headers,
        );
        expect(status).toBe(400);
    });

    test("POST /game/complete needs every title word", async () => {
        const refused = await send<{ error: string }>(
            "POST",
            "/api/game/complete",
            { guessCount: 3, guessedWords: ["tour"], hintsUsed: 0 },
            alice.headers,
        );
        expect(refused.status).toBe(400);
        expect(refused.body.error).toContain("Victoire non vérifiée");

        const invalid = await send(
            "POST",
            "/api/game/complete",
            { guessCount: 0, guessedWords: TITLE_WORDS },
            alice.headers,
        );
        expect(invalid.status).toBe(400);
    });

    test("POST /game/complete records the win once and ranks by arrival", async () => {
        const first = await send<CompleteGameResponse>(
            "POST",
            "/api/game/complete",
            { guessCount: 5, guessedWords: ["Tour", "EIFFEL"], hintsUsed: 1 },
            alice.headers,
        );
        expect(first.status).toBe(200);
        expect(first.body).toMatchObject({ success: true, rank: 1 });

        const second = await send<CompleteGameResponse>(
            "POST",
            "/api/game/complete",
            { guessCount: 8, guessedWords: TITLE_WORDS, hintsUsed: 0 },
            bob.headers,
        );
        expect(second.body.rank).toBe(2);

        // Replayed with a better score: the first record stands.
        const replay = await send<CompleteGameResponse>(
            "POST",
            "/api/game/complete",
            { guessCount: 1, guessedWords: TITLE_WORDS, hintsUsed: 0 },
            alice.headers,
        );
        expect(replay.body).toEqual(first.body);

        const today = await send<{
            entries: { name: string; value: number; rank: number }[];
        }>("GET", "/api/leaderboard/today");
        expect(
            today.body.entries.map((e) => [e.rank, e.name, e.value]),
        ).toEqual([
            [1, alice.name, 5],
            [2, bob.name, 8],
        ]);
    });

    test("POST /game/reveal only answers a verified win", async () => {
        const refused = await send("POST", "/api/game/reveal", {
            words: ["tour"],
        });
        expect(refused.status).toBe(403);
        const missing = await send("POST", "/api/game/reveal", {});
        expect(missing.status).toBe(400);

        const { status, body } = await send<RevealResponse>(
            "POST",
            "/api/game/reveal",
            {
                words: TITLE_WORDS,
            },
        );
        expect(status).toBe(200);
        expect(body.positions).toContainEqual({
            section: 1,
            part: "content",
            wordIndex: 2,
            display: "Gustave",
        });
    });

    test("GET /game/yesterday names yesterday's article", async () => {
        const { body } = await send("GET", "/api/game/yesterday");
        expect(body).toEqual({ title: "Arc de triomphe" });
    });

    describe("hints", () => {
        test("anonymous players unlock them with their guess count or a win", async () => {
            const locked = await send<{ error: string }>(
                "POST",
                "/api/game/hint",
                {
                    hintIndex: 0,
                    guessCount: MIN_GUESSES_FOR_HINT - 1,
                },
            );
            expect(locked.status).toBe(403);

            const byCount = await send<HintResponse>("POST", "/api/game/hint", {
                hintIndex: 0,
                guessCount: MIN_GUESSES_FOR_HINT,
            });
            expect(byCount.status).toBe(200);
            expect(byCount.body).toEqual({
                imageUrl: `/api/game/hint/image?index=0&sig=${signHint(TODAY, 0)}`,
                hintIndex: 0,
                totalImages: 1,
            });

            const byWin = await send("POST", "/api/game/hint", {
                hintIndex: 0,
                guessCount: 1,
                won: true,
            });
            expect(byWin.status).toBe(200);
        });

        test("signed-in players are judged on their saved state, not the request", async () => {
            const carol = await createUser("carol");
            const claim = { hintIndex: 0, guessCount: 99, won: true };
            expect(
                (await send("POST", "/api/game/hint", claim, carol.headers))
                    .status,
            ).toBe(403);

            await send(
                "POST",
                "/api/game/state",
                cacheWith(MIN_GUESSES_FOR_HINT - 1),
                carol.headers,
            );
            expect(
                (await send("POST", "/api/game/hint", claim, carol.headers))
                    .status,
            ).toBe(403);

            await send(
                "POST",
                "/api/game/state",
                cacheWith(MIN_GUESSES_FOR_HINT),
                carol.headers,
            );
            const unlocked = await send<HintResponse>(
                "POST",
                "/api/game/hint",
                { hintIndex: 0, guessCount: 0 },
                carol.headers,
            );
            expect(unlocked.status).toBe(200);
        });

        test("an index past the article's images is 404, a malformed one 400", async () => {
            const body = { hintIndex: 1, guessCount: 50 };
            expect((await send("POST", "/api/game/hint", body)).status).toBe(
                404,
            );
            expect(
                (
                    await send("POST", "/api/game/hint", {
                        hintIndex: -1,
                        guessCount: 50,
                    })
                ).status,
            ).toBe(400);
            expect(
                (
                    await send("POST", "/api/game/hint", {
                        hintIndex: "0",
                        guessCount: 50,
                    })
                ).status,
            ).toBe(400);
        });

        test("the signature binds the day and the index", () => {
            const sig = signHint(TODAY, 0);
            expect(verifyHint(TODAY, 0, sig)).toBe(true);
            expect(verifyHint(TODAY, 1, sig)).toBe(false);
            expect(verifyHint(YESTERDAY, 0, sig)).toBe(false);
            expect(verifyHint(TODAY, 0, `${sig.slice(0, -2)}AA`)).toBe(false);
            expect(verifyHint(TODAY, 0, "")).toBe(false);
        });

        test("GET /game/hint/image refuses an unsigned or forged URL", async () => {
            expect((await call("/api/game/hint/image?index=0")).status).toBe(
                400,
            );
            const forged = await call(
                `/api/game/hint/image?index=0&sig=${signHint(YESTERDAY, 0)}`,
            );
            expect(forged.status).toBe(403);
            expect(await forged.json()).toEqual({
                error: "Indice non débloqué",
            });
        });

        test("GET /game/hint/image serves the obfuscated image of a signed URL", async () => {
            const response = await call(
                `/api/game/hint/image?index=0&sig=${signHint(TODAY, 0)}`,
            );
            expect(response.status).toBe(200);
            expect(response.headers.get("content-type")).toBe("image/webp");
            const bytes = new Uint8Array(await response.arrayBuffer());
            const meta = await sharp(bytes).metadata();
            expect(meta.format).toBe("webp");
            expect([meta.width, meta.height]).toEqual([64, 48]);
        });
    });
});
