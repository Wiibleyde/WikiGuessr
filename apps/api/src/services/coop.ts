import {
    type CoopGuessModel as CoopGuess,
    type CoopLobbyModel as CoopLobby,
    type CoopPlayerModel as CoopPlayer,
    getPrisma,
    Prisma,
} from "@wikiguessr/db/client";
import { COOP_MAX_PLAYERS } from "@wikiguessr/shared/constants";
import type {
    CoopGuessEntry,
    CoopGuessResponse,
    CoopJoinResponse,
    CoopLobbyState,
    CoopLobbyStatus,
} from "@wikiguessr/shared/coop";
import type {
    MaskedArticle,
    MatchKind,
    NearbyGroup,
    WordPosition,
} from "@wikiguessr/shared/game";
import type { WikiPage, WikiSection } from "@wikiguessr/shared/wiki";
import {
    allPositions,
    buildGameIndex,
    evaluateGuess,
    type GameIndex,
    verifyWin,
} from "#api/game/engine";
import { HttpError } from "#api/http/errors";
import { coopHub } from "#api/realtime/hub";
import { dateToDayKey } from "#api/services/game-day";
import { fetchRandomWikiPage } from "#api/services/wiki";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const CODE_ATTEMPTS = 5;

/** In-memory game indexes of the lobbies in play, dropped after this long without use. */
const INDEX_IDLE_MS = 2 * 60 * 60 * 1000;

export const LOBBY_NOT_FOUND_MESSAGE = "Lobby introuvable";
export const PLAYER_NOT_FOUND_MESSAGE = "Joueur introuvable dans ce lobby";
export const NOT_LEADER_MESSAGE = "Seul le leader peut faire cela";

function isUniqueViolation(error: unknown): boolean {
    return (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
    );
}

export function generateLobbyCode(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
    let code = "";
    // The alphabet has exactly 32 letters: the low 5 bits of a random byte pick one uniformly.
    for (const byte of bytes) code += CODE_ALPHABET.charAt(byte & 31);
    return code;
}

// ─── Game indexes ─────────────────────────────────────────────────────────────

const indexes = new Map<string, { index: GameIndex; lastAccess: number }>();

function lobbyIndex(lobby: CoopLobby): GameIndex | null {
    const cached = indexes.get(lobby.code);
    if (cached) {
        cached.lastAccess = Date.now();
        return cached.index;
    }
    if (!lobby.wikiTitle || !lobby.wikiSections) return null;
    // Rebuilt from the row after a restart of the API or an idle eviction.
    const index = buildGameIndex({
        title: lobby.wikiTitle,
        sections: lobby.wikiSections as unknown as WikiSection[],
        images: lobby.wikiImages,
        date: dateToDayKey(lobby.createdAt),
    });
    indexes.set(lobby.code, { index, lastAccess: Date.now() });
    return index;
}

function requireIndex(lobby: CoopLobby): GameIndex {
    const index = lobbyIndex(lobby);
    if (!index) throw new HttpError(400, "La partie n'a pas encore commencé");
    return index;
}

export function evictIdleIndexes(now: number = Date.now()): void {
    for (const [code, entry] of indexes) {
        if (now - entry.lastAccess > INDEX_IDLE_MS) indexes.delete(code);
    }
}

export function evictIndex(code: string): void {
    indexes.delete(code);
}

// ─── Lookups ──────────────────────────────────────────────────────────────────

type PlayerWithLobby = CoopPlayer & { lobby: CoopLobby };

async function requirePlayer(
    code: string,
    playerToken: string,
): Promise<PlayerWithLobby> {
    const player = await getPrisma().coopPlayer.findUnique({
        where: { token: playerToken },
        include: { lobby: true },
    });
    if (!player || player.lobby.code !== code) {
        throw new HttpError(404, PLAYER_NOT_FOUND_MESSAGE);
    }
    return player;
}

async function requireLeader(
    code: string,
    playerToken: string,
): Promise<PlayerWithLobby> {
    const player = await requirePlayer(code, playerToken);
    if (!player.isLeader) throw new HttpError(403, NOT_LEADER_MESSAGE);
    return player;
}

/** The player of `code` holding `token`, for the lobby socket. */
export async function findSocketPlayer(
    code: string,
    token: string,
): Promise<{ lobbyFound: boolean; playerId: number | null }> {
    const prisma = getPrisma();
    const lobby = await prisma.coopLobby.findUnique({
        where: { code },
        select: { id: true },
    });
    if (!lobby) return { lobbyFound: false, playerId: null };
    if (!token) return { lobbyFound: true, playerId: null };
    const player = await prisma.coopPlayer.findUnique({
        where: { token },
        select: { id: true, lobbyId: true },
    });
    return {
        lobbyFound: true,
        playerId: player?.lobbyId === lobby.id ? player.id : null,
    };
}

type GuessWithPlayer = CoopGuess & {
    player: { id: number; displayName: string };
};

function toGuessEntry(guess: GuessWithPlayer): CoopGuessEntry {
    return {
        id: guess.id,
        word: guess.word,
        found: guess.found,
        match: guess.match as MatchKind | null,
        occurrences: guess.occurrences,
        temperature: guess.temperature,
        positions: guess.positions as unknown as WordPosition[],
        nearby: guess.nearby as unknown as NearbyGroup[],
        player: guess.player,
        createdAt: guess.createdAt.toISOString(),
    };
}

const GUESS_PLAYER = { player: { select: { id: true, displayName: true } } };

// ─── Lobby membership ─────────────────────────────────────────────────────────

export async function createLobby(
    displayName: string,
    userId: string | null,
): Promise<CoopJoinResponse> {
    const playerToken = crypto.randomUUID();
    for (let attempt = 1; ; attempt++) {
        try {
            const lobby = await getPrisma().coopLobby.create({
                data: {
                    code: generateLobbyCode(),
                    maxPlayers: COOP_MAX_PLAYERS,
                    players: {
                        create: {
                            displayName,
                            token: playerToken,
                            isLeader: true,
                            userId,
                        },
                    },
                },
                include: { players: true },
            });
            const leader = lobby.players[0];
            if (!leader) throw new Error("lobby created without its leader");
            return {
                code: lobby.code,
                playerId: leader.id,
                playerToken,
                isLeader: true,
            };
        } catch (error) {
            if (!isUniqueViolation(error) || attempt >= CODE_ATTEMPTS)
                throw error;
        }
    }
}

export async function joinLobby(
    code: string,
    displayName: string,
    userId: string | null,
): Promise<CoopJoinResponse> {
    const prisma = getPrisma();
    const lobby = await prisma.coopLobby.findUnique({
        where: { code },
        include: { players: { orderBy: { joinedAt: "asc" } } },
    });
    if (!lobby) throw new HttpError(404, LOBBY_NOT_FOUND_MESSAGE);
    if (lobby.status === "finished") {
        throw new HttpError(400, "La partie est terminée");
    }

    // A signed-in player opening the lobby again (another tab, another device) gets their seat back.
    const existing =
        userId === null
            ? undefined
            : lobby.players.find((p) => p.userId === userId);
    if (existing) {
        return {
            code: lobby.code,
            playerId: existing.id,
            playerToken: existing.token,
            isLeader: existing.isLeader,
        };
    }
    // Anonymous players reconnect with the token they stored: a name never hands a seat over.
    const lowered = displayName.toLowerCase();
    if (lobby.players.some((p) => p.displayName.toLowerCase() === lowered)) {
        throw new HttpError(409, "Ce pseudo est déjà pris dans ce lobby");
    }
    if (lobby.players.length >= lobby.maxPlayers) {
        throw new HttpError(400, "Le lobby est plein");
    }

    const playerToken = crypto.randomUUID();
    const player = await prisma.coopPlayer.create({
        data: { lobbyId: lobby.id, displayName, token: playerToken, userId },
    });
    coopHub.publish(code, {
        type: "player_joined",
        payload: { playerId: player.id, displayName: player.displayName },
    });
    return { code, playerId: player.id, playerToken, isLeader: false };
}

export async function leaveLobby(
    code: string,
    playerToken: string,
): Promise<void> {
    const prisma = getPrisma();
    const player = await requirePlayer(code, playerToken);
    const others = await prisma.coopPlayer.findMany({
        where: { lobbyId: player.lobbyId, id: { not: player.id } },
        orderBy: { joinedAt: "asc" },
    });

    if (others.length === 0) {
        await prisma.coopLobby.delete({ where: { id: player.lobbyId } });
        evictIndex(code);
        coopHub.disconnect(code);
        return;
    }

    const newLeader = player.isLeader ? others[0] : undefined;
    await prisma.$transaction([
        prisma.coopPlayer.delete({ where: { id: player.id } }),
        ...(newLeader
            ? [
                  prisma.coopPlayer.update({
                      where: { id: newLeader.id },
                      data: { isLeader: true },
                  }),
              ]
            : []),
    ]);
    coopHub.disconnect(code, player.id);
    coopHub.publish(code, {
        type: "player_left",
        payload: { playerId: player.id, displayName: player.displayName },
    });
    if (newLeader) {
        coopHub.publish(code, {
            type: "leader_changed",
            payload: {
                newLeaderId: newLeader.id,
                displayName: newLeader.displayName,
            },
        });
    }
}

// ─── Game ─────────────────────────────────────────────────────────────────────

const GAME_ALREADY_STARTED_MESSAGE = "La partie a déjà commencé";
const GAME_NOT_PLAYING_MESSAGE = "Aucune partie en cours";

export async function getLobbyState(code: string): Promise<CoopLobbyState> {
    const lobby = await getPrisma().coopLobby.findUnique({
        where: { code },
        include: {
            players: { orderBy: { joinedAt: "asc" } },
            guesses: { orderBy: { createdAt: "desc" }, include: GUESS_PLAYER },
        },
    });
    if (!lobby) throw new HttpError(404, LOBBY_NOT_FOUND_MESSAGE);

    const status = lobby.status as CoopLobbyStatus;
    const index = status === "waiting" ? null : lobbyIndex(lobby);
    const guessCounts = new Map<number, number>();
    for (const guess of lobby.guesses) {
        guessCounts.set(
            guess.playerId,
            (guessCounts.get(guess.playerId) ?? 0) + 1,
        );
    }
    return {
        lobby: {
            code: lobby.code,
            status,
            maxPlayers: lobby.maxPlayers,
            createdAt: lobby.createdAt.toISOString(),
        },
        players: lobby.players.map((p) => ({
            id: p.id,
            displayName: p.displayName,
            isLeader: p.isLeader,
            guessCount: guessCounts.get(p.id) ?? 0,
        })),
        guesses: lobby.guesses.map(toGuessEntry),
        article: index?.article.maskedArticle ?? null,
        ...(index && (status === "finished" || status === "abandoned")
            ? { revealAll: allPositions(index.article) }
            : {}),
    };
}

export async function startGame(
    code: string,
    playerToken: string,
): Promise<MaskedArticle> {
    const { lobby } = await requireLeader(code, playerToken);
    if (lobby.status !== "waiting") {
        throw new HttpError(400, GAME_ALREADY_STARTED_MESSAGE);
    }
    let wikiPage: WikiPage;
    try {
        wikiPage = await fetchRandomWikiPage();
    } catch {
        throw new HttpError(
            503,
            "Wikipédia ne répond pas, réessayez dans un instant",
        );
    }
    const prisma = getPrisma();
    // Conditional: of two concurrent starts, only one sets the article.
    const { count } = await prisma.coopLobby.updateMany({
        where: { id: lobby.id, status: "waiting" },
        data: {
            status: "playing",
            wikiTitle: wikiPage.title,
            wikiSections: wikiPage.sections.map((s) => ({
                title: s.title,
                content: s.content,
            })),
            wikiImages: wikiPage.images,
            wikiUrl: wikiPage.url,
        },
    });
    if (count === 0) throw new HttpError(400, GAME_ALREADY_STARTED_MESSAGE);

    const index = buildGameIndex({
        title: wikiPage.title,
        sections: wikiPage.sections,
        images: wikiPage.images,
        date: dateToDayKey(lobby.createdAt),
    });
    indexes.set(code, { index, lastAccess: Date.now() });
    const article = index.article.maskedArticle;
    coopHub.publish(code, { type: "game_started", payload: { article } });
    return article;
}

export async function submitGuess(
    code: string,
    playerToken: string,
    word: string,
): Promise<CoopGuessResponse> {
    const prisma = getPrisma();
    const player = await requirePlayer(code, playerToken);
    const { lobby } = player;
    if (lobby.status !== "playing") {
        throw new HttpError(400, GAME_NOT_PLAYING_MESSAGE);
    }
    const index = requireIndex(lobby);
    const result = evaluateGuess(index, word);
    if (!result.known) return { known: false, guess: null, won: false };

    const lobbyWord = {
        lobbyId_word: { lobbyId: lobby.id, word: result.word },
    };
    // Someone already tried this word: nothing new to reveal, nothing to broadcast.
    const previous = await prisma.coopGuess.findUnique({
        where: lobbyWord,
        include: GUESS_PLAYER,
    });
    if (previous)
        return { known: true, guess: toGuessEntry(previous), won: false };

    let created: GuessWithPlayer;
    try {
        created = await prisma.coopGuess.create({
            data: {
                lobbyId: lobby.id,
                playerId: player.id,
                word: result.word,
                found: result.found,
                match: result.match,
                occurrences: result.occurrences,
                temperature: result.temperature,
                positions: result.positions.map((p) => ({ ...p })),
                nearby: result.nearby.map((group) => ({
                    score: group.score,
                    slots: group.slots.map((slot) => ({ ...slot })),
                })),
            },
            include: GUESS_PLAYER,
        });
    } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        const raced = await prisma.coopGuess.findUniqueOrThrow({
            where: lobbyWord,
            include: GUESS_PLAYER,
        });
        return { known: true, guess: toGuessEntry(raced), won: false };
    }

    const guess = toGuessEntry(created);
    coopHub.publish(code, { type: "guess_result", payload: { guess } });
    if (!result.found) return { known: true, guess, won: false };

    const found = await prisma.coopGuess.findMany({
        where: { lobbyId: lobby.id, found: true },
        select: { word: true },
    });
    if (
        !verifyWin(
            index,
            found.map((g) => g.word),
        )
    ) {
        return { known: true, guess, won: false };
    }
    // Conditional: two winning guesses at once announce one victory.
    const { count } = await prisma.coopLobby.updateMany({
        where: { id: lobby.id, status: "playing" },
        data: { status: "finished" },
    });
    if (count === 1) {
        const [totalGuesses, playerCount] = await Promise.all([
            prisma.coopGuess.count({ where: { lobbyId: lobby.id } }),
            prisma.coopPlayer.count({ where: { lobbyId: lobby.id } }),
        ]);
        coopHub.publish(code, {
            type: "game_won",
            payload: {
                totalGuesses,
                playerCount,
                positions: allPositions(index.article),
            },
        });
    }
    return { known: true, guess, won: true };
}

export async function restartGame(
    code: string,
    playerToken: string,
): Promise<void> {
    const { lobby } = await requireLeader(code, playerToken);
    if (lobby.status !== "finished" && lobby.status !== "abandoned") {
        throw new HttpError(400, "La partie n'est pas terminée");
    }
    const prisma = getPrisma();
    await prisma.$transaction([
        prisma.coopGuess.deleteMany({ where: { lobbyId: lobby.id } }),
        prisma.coopLobby.update({
            where: { id: lobby.id },
            data: {
                status: "waiting",
                wikiTitle: null,
                wikiSections: Prisma.DbNull,
                wikiImages: [],
                wikiUrl: null,
            },
        }),
    ]);
    evictIndex(code);
    coopHub.publish(code, { type: "game_reset", payload: {} });
}

export async function abandonGame(
    code: string,
    playerToken: string,
): Promise<void> {
    const { lobby } = await requireLeader(code, playerToken);
    if (lobby.status !== "playing") {
        throw new HttpError(400, GAME_NOT_PLAYING_MESSAGE);
    }
    const index = requireIndex(lobby);
    const { count } = await getPrisma().coopLobby.updateMany({
        where: { id: lobby.id, status: "playing" },
        data: { status: "abandoned" },
    });
    if (count === 0) throw new HttpError(400, GAME_NOT_PLAYING_MESSAGE);
    coopHub.publish(code, {
        type: "game_abandoned",
        payload: { positions: allPositions(index.article) },
    });
}

// ─── Retention ────────────────────────────────────────────────────────────────

export const COOP_RETENTION_MS = 48 * 60 * 60 * 1000;

/** Deletes the lobbies nobody touched for 48 hours, with their players and guesses. */
export async function purgeStaleLobbies(
    now: Date = new Date(),
): Promise<number> {
    const cutoff = new Date(now.getTime() - COOP_RETENTION_MS);
    const prisma = getPrisma();
    const stale = await prisma.coopLobby.findMany({
        where: {
            updatedAt: { lt: cutoff },
            players: { none: { joinedAt: { gte: cutoff } } },
            guesses: { none: { createdAt: { gte: cutoff } } },
        },
        select: { id: true, code: true },
    });
    if (stale.length === 0) return 0;
    const { count } = await prisma.coopLobby.deleteMany({
        where: { id: { in: stale.map((lobby) => lobby.id) } },
    });
    for (const lobby of stale) {
        evictIndex(lobby.code);
        coopHub.disconnect(lobby.code);
    }
    return count;
}
