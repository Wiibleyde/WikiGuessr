import { Prisma } from "@wikiguessr/db/client";
import { Elysia } from "elysia";
import { z } from "zod";
import { errorFields, log } from "#api/http/logger";

// Every schema message reaches the player as is: French, like the rest of the site.
z.config(z.locales.fr());

export interface ErrorEnvelope {
    error: string;
}

export class HttpError extends Error {
    readonly httpStatus: number;
    readonly headers: Record<string, string>;

    constructor(
        httpStatus: number,
        message: string,
        headers: Record<string, string> = {},
    ) {
        super(message);
        this.name = "HttpError";
        this.httpStatus = httpStatus;
        this.headers = headers;
    }
}

export const INVALID_REQUEST_MESSAGE = "Requête invalide";
export const NOT_FOUND_MESSAGE = "Ressource introuvable";
export const INTERNAL_MESSAGE = "Erreur interne";

interface ValidationIssueLike {
    message?: unknown;
}

function firstIssueMessage(issues: ValidationIssueLike[]): string {
    const message = issues[0]?.message;
    return typeof message === "string" && message.length > 0
        ? message
        : INVALID_REQUEST_MESSAGE;
}

// P2025: the row vanished between a read and the write that needed it (a lobby deleted by its
// last player while someone else acted on it).
function isRecordNotFound(error: unknown): boolean {
    return (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
    );
}

export const errorEnvelope = new Elysia({ name: "wikiguessr/error-envelope" })
    .error({ HTTP_ERROR: HttpError })
    .onError(
        { as: "global" },
        ({ code, error, set, request }): ErrorEnvelope | undefined => {
            switch (code) {
                case "HTTP_ERROR":
                    set.status = error.httpStatus;
                    Object.assign(set.headers, error.headers);
                    return { error: error.message };
                case "VALIDATION":
                    set.status = 400;
                    return { error: firstIssueMessage(error.all) };
                case "PARSE":
                case "INVALID_COOKIE_SIGNATURE":
                case "INVALID_FILE_TYPE":
                    set.status = 400;
                    return { error: INVALID_REQUEST_MESSAGE };
                case "NOT_FOUND":
                    set.status = 404;
                    return { error: NOT_FOUND_MESSAGE };
                default: {
                    if (typeof code === "number") return undefined;
                    if (isRecordNotFound(error)) {
                        set.status = 404;
                        return { error: NOT_FOUND_MESSAGE };
                    }
                    log("error", "unhandled error", {
                        method: request.method,
                        path: new URL(request.url).pathname,
                        ...errorFields(error),
                    });
                    set.status = 500;
                    return { error: INTERNAL_MESSAGE };
                }
            }
        },
    );
