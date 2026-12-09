import { Elysia } from "elysia";
import { getEnv } from "#api/env";
import { HttpError } from "#api/http/errors";

const SAFE_METHODS: Record<string, true> = {
    GET: true,
    HEAD: true,
    OPTIONS: true,
};

let origins: Set<string> | undefined;

function allowedOrigins(): Set<string> {
    if (origins) return origins;
    const env = getEnv();
    origins = new Set([
        new URL(env.APP_URL).origin,
        new URL(env.BETTER_AUTH_URL).origin,
    ]);
    return origins;
}

export function isForeignOrigin(origin: string | null): boolean {
    return origin !== null && !allowedOrigins().has(origin);
}

// A browser always sends Origin on a cross-origin write: refusing a foreign one keeps another
// site from posting with the player's session cookie. A request without Origin (SSR, curl)
// carries no ambient cookie risk.
export const requestGuards = new Elysia({
    name: "wikiguessr/request-guards",
}).onRequest(({ request, set }) => {
    set.headers["cache-control"] = "no-store";
    if (SAFE_METHODS[request.method]) return;
    if (isForeignOrigin(request.headers.get("origin"))) {
        throw new HttpError(403, "Origine non autorisée");
    }
});
