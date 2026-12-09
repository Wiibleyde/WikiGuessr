import { createAuthClient } from "better-auth/react";

function createClient() {
    return createAuthClient({
        baseURL: window.location.origin,
        basePath: "/api/auth",
    });
}

type AuthClient = ReturnType<typeof createClient>;

let client: AuthClient | undefined;

// Created on first use, never at import: this module is also evaluated during SSR, where
// there is no window and no browser session to hold.
export function getAuthClient(): AuthClient {
    client ??= createClient();
    return client;
}

export async function signInWithDiscord(): Promise<void> {
    const { pathname, search } = window.location;
    await getAuthClient().signIn.social({
        provider: "discord",
        callbackURL: `${pathname}${search}`,
    });
}

export async function signOut(): Promise<void> {
    await getAuthClient().signOut();
}
