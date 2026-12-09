import { Elysia } from "elysia";
import { type AuthUser, getAuth } from "#api/auth/auth";

export type { AuthUser } from "#api/auth/auth";

interface AuthSession {
    user: AuthUser | null;
    setCookies: string[];
}

// `returnHeaders`: once a session passes `updateAge`, Better Auth extends it and answers a
// renewed cookie. Dropped, the browser would keep the sign-in Max-Age and log out an active
// player a week later.
async function resolveAuthSession(headers: Headers): Promise<AuthSession> {
    const result = await getAuth().api.getSession({
        headers,
        returnHeaders: true,
    });
    const user = result.response?.user;
    return {
        user: user
            ? {
                  id: user.id,
                  name: user.name,
                  email: user.email,
                  image: user.image ?? null,
              }
            : null,
        setCookies: result.headers.getSetCookie(),
    };
}

interface CookieSetter {
    headers: { "set-cookie"?: string | string[] };
}

function forwardCookies(set: CookieSetter, cookies: string[]): void {
    if (cookies.length === 0) return;
    const current = set.headers["set-cookie"];
    const existing =
        current === undefined
            ? []
            : Array.isArray(current)
              ? current
              : [current];
    set.headers["set-cookie"] = [...existing, ...cookies];
}

export async function resolveRequestUser(
    request: Request,
    set: CookieSetter,
): Promise<AuthUser | null> {
    const { user, setCookies } = await resolveAuthSession(request.headers);
    forwardCookies(set, setCookies);
    return user;
}

export const UNAUTHENTICATED_MESSAGE = "Non authentifié";

export const authPlugin = new Elysia({ name: "wikiguessr/auth" }).macro({
    auth: {
        async resolve({ status, request, set }) {
            const user = await resolveRequestUser(request, set);
            if (!user) return status(401, { error: UNAUTHENTICATED_MESSAGE });
            return { user };
        },
    },
    optionalAuth: {
        async resolve({ request, set }) {
            return { user: await resolveRequestUser(request, set) };
        },
    },
});
