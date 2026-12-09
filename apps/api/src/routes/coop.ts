import {
    COOP_CODE_REGEX,
    DISPLAY_NAME_MAX_LENGTH,
    MAX_GUESS_LENGTH,
} from "@wikiguessr/shared/constants";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "#api/auth/plugin";
import {
    clientAddress,
    coopGuessRateLimiter,
    enforceRateLimit,
} from "#api/http/rate-limit";
import {
    abandonGame,
    createLobby,
    getLobbyState,
    joinLobby,
    leaveLobby,
    restartGame,
    startGame,
    submitGuess,
} from "#api/services/coop";

const INVALID_CODE_MESSAGE = "Code invalide (6 caractères attendus)";

export const lobbyCode = z
    .string()
    .trim()
    .toUpperCase()
    .regex(COOP_CODE_REGEX, INVALID_CODE_MESSAGE);

const displayName = z
    .string()
    .trim()
    .min(1, "Pseudo requis")
    .max(
        DISPLAY_NAME_MAX_LENGTH,
        `Pseudo trop long (${DISPLAY_NAME_MAX_LENGTH} caractères max)`,
    );

const playerToken = z.string().min(1, "Jeton joueur requis").max(64);

const codeParams = z.object({ code: lobbyCode });
const tokenBody = z.object({ playerToken });

const SUCCESS = { success: true as const };

// The players' accounts come from the session cookie only: a body never names a user.
export const coopRoutes = new Elysia({
    name: "wikiguessr/coop",
    prefix: "/coop",
})
    .use(authPlugin)
    .post(
        "/",
        ({ user, body }) => createLobby(body.displayName, user?.id ?? null),
        {
            optionalAuth: true,
            body: z.object({ displayName }),
        },
    )
    .post(
        "/join",
        ({ user, body }) =>
            joinLobby(body.code, body.displayName, user?.id ?? null),
        {
            optionalAuth: true,
            body: z.object({ code: lobbyCode, displayName }),
        },
    )
    .get("/:code", ({ params }) => getLobbyState(params.code), {
        params: codeParams,
    })
    .post(
        "/:code/start",
        async ({ params, body }) => ({
            article: await startGame(params.code, body.playerToken),
        }),
        { params: codeParams, body: tokenBody },
    )
    .post(
        "/:code/guess",
        ({ params, body, request, server }) => {
            enforceRateLimit(
                coopGuessRateLimiter,
                clientAddress(request, server),
            );
            return submitGuess(params.code, body.playerToken, body.word);
        },
        {
            params: codeParams,
            body: z.object({
                playerToken,
                word: z
                    .string()
                    .trim()
                    .min(1, "Mot manquant")
                    .max(MAX_GUESS_LENGTH, "Mot trop long"),
            }),
        },
    )
    .post(
        "/:code/leave",
        async ({ params, body }) => {
            await leaveLobby(params.code, body.playerToken);
            return SUCCESS;
        },
        { params: codeParams, body: tokenBody },
    )
    .post(
        "/:code/restart",
        async ({ params, body }) => {
            await restartGame(params.code, body.playerToken);
            return SUCCESS;
        },
        { params: codeParams, body: tokenBody },
    )
    .post(
        "/:code/abandon",
        async ({ params, body }) => {
            await abandonGame(params.code, body.playerToken);
            return SUCCESS;
        },
        { params: codeParams, body: tokenBody },
    );
