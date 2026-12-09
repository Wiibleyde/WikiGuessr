import { createIsomorphicFn } from "@tanstack/react-start";
import {
    appendResponseHeader,
    getRequestHeader,
    getRequestIP,
} from "@tanstack/react-start/server";

export const NETWORK_ERROR_MESSAGE =
    "Connexion impossible. Vérifiez votre réseau et réessayez.";

const STATUS_MESSAGES: Readonly<Record<number, string>> = {
    401: "Vous devez être connecté.",
    403: "Action non autorisée.",
    404: "Ressource introuvable.",
    429: "Trop de requêtes, patientez quelques secondes.",
};

const SERVER_ERROR_MESSAGE =
    "Une erreur est survenue. Réessayez dans un instant.";

export class ApiError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = "ApiError";
        this.status = status;
    }
}

interface ApiTarget {
    origin: string;
    headers: Record<string, string>;
    forwardCookies: boolean;
}

// The browser calls its own origin (Caddy in production, the Nitro dev proxy in dev). The SSR
// server calls the API directly, with the visitor's cookies and address forwarded so a
// server-rendered page sees the same session and rate-limit bucket as the browser would.
const resolveTarget = createIsomorphicFn()
    .server((): ApiTarget => {
        const origin = process.env.API_INTERNAL_URL ?? "http://localhost:3001";
        const headers: Record<string, string> = {};
        const cookie = getRequestHeader("cookie");
        if (cookie) headers.cookie = cookie;
        const forwardedFor =
            getRequestHeader("x-forwarded-for") ?? getRequestIP();
        if (forwardedFor) headers["x-forwarded-for"] = forwardedFor;
        return { origin, headers, forwardCookies: true };
    })
    .client(
        (): ApiTarget => ({ origin: "", headers: {}, forwardCookies: false }),
    );

// Better Auth slides the session on a read and answers with a renewed cookie: dropped during
// SSR, the browser would keep the sign-in expiry and be logged out sooner than it should.
const forwardSetCookie = createIsomorphicFn()
    .server((response: Response): void => {
        const cookies = response.headers.getSetCookie();
        if (cookies.length > 0) appendResponseHeader("set-cookie", cookies);
    })
    .client((): void => {});

async function errorMessage(response: Response): Promise<string> {
    try {
        const body: unknown = await response.json();
        if (
            typeof body === "object" &&
            body !== null &&
            "error" in body &&
            typeof body.error === "string" &&
            body.error.length > 0
        ) {
            return body.error;
        }
    } catch {
        // Not JSON: fall back to the status text below.
    }
    return STATUS_MESSAGES[response.status] ?? SERVER_ERROR_MESSAGE;
}

export interface ApiRequestInit {
    /** The edge WAF (OWASP CRS) bans any other method. */
    method?: "GET" | "POST";
    body?: unknown;
    signal?: AbortSignal;
}

/** Calls `/api{path}` and returns the parsed JSON body, or throws an {@link ApiError}. */
export async function apiFetch<T>(
    path: string,
    init: ApiRequestInit = {},
): Promise<T> {
    const target = resolveTarget();
    const headers: Record<string, string> = { ...target.headers };
    if (init.body !== undefined) headers["content-type"] = "application/json";
    let response: Response;
    try {
        response = await fetch(`${target.origin}/api${path}`, {
            method: init.method ?? "GET",
            headers,
            body:
                init.body === undefined ? undefined : JSON.stringify(init.body),
            signal: init.signal,
            credentials: "same-origin",
        });
    } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
            throw error;
        }
        throw new ApiError(0, NETWORK_ERROR_MESSAGE);
    }
    if (target.forwardCookies) forwardSetCookie(response);
    if (!response.ok) {
        throw new ApiError(response.status, await errorMessage(response));
    }
    return (await response.json()) as T;
}

export function errorText(error: unknown): string {
    if (error instanceof ApiError) return error.message;
    return SERVER_ERROR_MESSAGE;
}
