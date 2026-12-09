import { Elysia } from "elysia";
import { getAuth, isDiscordEnabled } from "#api/auth/auth";

export interface AuthConfigResponse {
    discord: boolean;
}

// `parse: 'none'`: Better Auth reads the body itself, and a stream Elysia consumed is empty.
// A plain route rather than `mount()`, which would strip the /api/auth prefix it routes on.
export const authRoutes = new Elysia({ name: "wikiguessr/auth-routes" })
    .all("/auth/*", ({ request }) => getAuth().handler(request), {
        parse: "none",
    })
    .get(
        "/auth-config",
        (): AuthConfigResponse => ({ discord: isDiscordEnabled() }),
    );
