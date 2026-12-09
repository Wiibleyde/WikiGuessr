import { getPrisma } from "@wikiguessr/db/client";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { type Env, getEnv } from "#api/env";
import { log } from "#api/http/logger";

export const AUTH_BASE_PATH = "/api/auth";
export const AUTH_COOKIE_PREFIX = "wikiguessr";

export interface AuthUser {
    id: string;
    name: string;
    email: string;
    image: string | null;
}

interface SocialProviders {
    discord?: {
        clientId: string;
        clientSecret: string;
        overrideUserInfoOnSignIn: boolean;
    };
}

function socialProviders(env: Env): SocialProviders {
    if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) return {};
    return {
        discord: {
            clientId: env.DISCORD_CLIENT_ID,
            clientSecret: env.DISCORD_CLIENT_SECRET,
            // The leaderboards show the Discord name and avatar: keep them current.
            overrideUserInfoOnSignIn: true,
        },
    };
}

function createAuth(env: Env) {
    return betterAuth({
        appName: "WikiGuessr",
        baseURL: env.BETTER_AUTH_URL,
        basePath: AUTH_BASE_PATH,
        secret: env.BETTER_AUTH_SECRET,
        trustedOrigins: [env.APP_URL],
        telemetry: { enabled: false },
        logger: {
            level: "warn",
            log: (level, message) =>
                log(level === "error" ? "error" : "warn", "better-auth", {
                    detail: message,
                }),
        },
        database: prismaAdapter(getPrisma(), { provider: "postgresql" }),
        advanced: {
            cookiePrefix: AUTH_COOKIE_PREFIX,
            useSecureCookies: env.NODE_ENV === "production",
        },
        socialProviders: socialProviders(env),
    });
}

// Better Auth infers its API from the options object: the instance type has no other name.
type Auth = ReturnType<typeof createAuth>;

let instance: Auth | undefined;

export function getAuth(): Auth {
    instance ??= createAuth(getEnv());
    return instance;
}

export function isDiscordEnabled(): boolean {
    const env = getEnv();
    return (
        env.DISCORD_CLIENT_ID !== undefined &&
        env.DISCORD_CLIENT_SECRET !== undefined
    );
}
