import { MAX_GUESS_LENGTH } from "@wikiguessr/shared/constants";
import type { GameStateResponse } from "@wikiguessr/shared/game";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "#api/auth/plugin";
import {
    clientAddress,
    enforceRateLimit,
    guessRateLimiter,
} from "#api/http/rate-limit";
import { getYesterdayTitle } from "#api/services/daily-game";
import {
    completeGame,
    getGameState,
    getHint,
    getHintImageBytes,
    getMaskedArticle,
    revealAll,
    saveGameState,
    submitGuess,
} from "#api/services/game";
import { OBFUSCATION_PROFILE } from "#api/services/hint-image";

const MAX_GUESSES = 10_000;
const MAX_REVEALED = 50_000;

const guessWord = z
    .string()
    .trim()
    .min(1, "Mot manquant")
    .max(MAX_GUESS_LENGTH, "Mot trop long");

const wordList = z
    .array(z.string().min(1).max(MAX_GUESS_LENGTH))
    .min(1, "Liste de mots manquante")
    .max(MAX_GUESSES);

const slotKey = z.string().max(32);

const gameCacheSchema = z.object({
    guesses: z
        .array(
            z.object({
                word: z.string().max(MAX_GUESS_LENGTH),
                found: z.boolean(),
                match: z.enum(["exact", "inflection", "typo"]).nullable(),
                occurrences: z.number().int().min(0),
                temperature: z.number().min(0).max(100).nullable(),
                slots: z.array(z.string().max(32)).max(5000).optional(),
                player: z
                    .object({ id: z.number().int(), displayName: z.string() })
                    .optional(),
            }),
        )
        .max(MAX_GUESSES),
    revealed: z
        .record(slotKey, z.string().max(MAX_GUESS_LENGTH))
        .refine((map) => Object.keys(map).length <= MAX_REVEALED),
    hints: z
        .record(
            slotKey,
            z.object({
                word: z.string().max(MAX_GUESS_LENGTH),
                score: z.number().min(0).max(1),
            }),
        )
        .refine((map) => Object.keys(map).length <= MAX_REVEALED),
    saved: z.boolean().optional(),
    revealedImages: z.array(z.string().max(500)).max(100).optional(),
});

export const gameRoutes = new Elysia({
    name: "wikiguessr/game",
    prefix: "/game",
})
    .use(authPlugin)
    .get("/", async ({ set }) => {
        set.headers["cache-control"] = "no-store, no-cache, must-revalidate";
        return getMaskedArticle();
    })
    .post(
        "/guess",
        ({ body, request, server }) => {
            enforceRateLimit(guessRateLimiter, clientAddress(request, server));
            return submitGuess(body.word);
        },
        { body: z.object({ word: guessWord }) },
    )
    .get(
        "/state",
        async ({ user }): Promise<GameStateResponse> => ({
            state: await getGameState(user.id),
        }),
        { auth: true },
    )
    // POST, not PUT: the edge WAF (OWASP CRS 911100) only allows GET, HEAD, POST and OPTIONS.
    .post(
        "/state",
        async ({ user, body }) => {
            await saveGameState(user.id, body);
            return { success: true as const };
        },
        { auth: true, body: gameCacheSchema },
    )
    .post("/complete", ({ user, body }) => completeGame(user.id, body), {
        auth: true,
        body: z.object({
            guessCount: z
                .number()
                .int()
                .min(1, "Nombre d'essais invalide")
                .max(MAX_GUESSES, "Nombre d'essais invalide"),
            guessedWords: wordList,
            hintsUsed: z.number().int().min(0).max(100).default(0),
        }),
    })
    .post("/reveal", ({ body }) => revealAll(body.words), {
        body: z.object({ words: wordList }),
    })
    .get("/yesterday", async () => ({ title: await getYesterdayTitle() }))
    .post(
        "/hint",
        ({ user, body }) =>
            getHint(user?.id ?? null, {
                hintIndex: body.hintIndex,
                guessCount: body.guessCount,
                won: body.won ?? false,
            }),
        {
            optionalAuth: true,
            body: z.object({
                hintIndex: z.number().int().min(0, "Indice invalide").max(100),
                guessCount: z.number().int().min(0).max(MAX_GUESSES),
                won: z.boolean().optional(),
            }),
        },
    )
    .get(
        "/hint/image",
        async ({ query }) => {
            const image = await getHintImageBytes(query.index, query.sig);
            return new Response(image, {
                headers: {
                    "content-type": "image/webp",
                    "cache-control": "private, no-store",
                    "x-wikiguessr-obfuscation": OBFUSCATION_PROFILE,
                },
            });
        },
        {
            query: z.object({
                index: z.coerce
                    .number()
                    .int()
                    .min(0, "Indice invalide")
                    .max(100),
                sig: z.string().min(1, "Signature manquante").max(128),
            }),
        },
    );
