import { setSystemTime } from "bun:test";
import { getPrisma } from "@wikiguessr/db/client";
import type { WikiSection } from "@wikiguessr/shared/wiki";
import { makeSignature } from "better-auth/crypto";
import { app } from "#api/app";
import { AUTH_COOKIE_PREFIX } from "#api/auth/auth";
import { getEnv } from "#api/env";
import { dayKeyToDate } from "#api/services/game-day";

export const RUN_ID = crypto.randomUUID().slice(0, 8);

export async function isDatabaseReachable(): Promise<boolean> {
    try {
        await getPrisma().$queryRaw`SELECT 1`;
        return true;
    } catch {
        return false;
    }
}

export function call(path: string, init: RequestInit = {}): Promise<Response> {
    return app.handle(new Request(`http://localhost${path}`, init));
}

export interface JsonResponse<T = unknown> {
    status: number;
    headers: Headers;
    body: T;
}

export async function send<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
): Promise<JsonResponse<T>> {
    const response = await call(path, {
        method,
        headers: {
            ...(body === undefined
                ? {}
                : { "content-type": "application/json" }),
            ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
        status: response.status,
        headers: response.headers,
        body: (text ? JSON.parse(text) : null) as T,
    };
}

/** A distinct client address per call site: the guess limiters are keyed on it. */
export function randomIp(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(3));
    return `10.${bytes[0]}.${bytes[1]}.${bytes[2]}`;
}

// ─── Users ────────────────────────────────────────────────────────────────────

export interface TestUser {
    id: string;
    name: string;
    headers: Record<string, string>;
}

const createdUserIds: string[] = [];

/**
 * A signed-in player without going through Discord: the user and session rows Better Auth would
 * write, and the signed session cookie it would set.
 */
export async function createUser(label: string): Promise<TestUser> {
    const id = `test-${RUN_ID}-${crypto.randomUUID()}`;
    const name = `${label} ${RUN_ID}`;
    const token = crypto.randomUUID().replaceAll("-", "");
    const prisma = getPrisma();
    await prisma.user.create({
        data: { id, name, email: `${id}@test.wikiguessr.local` },
    });
    createdUserIds.push(id);
    await prisma.session.create({
        data: {
            id: crypto.randomUUID(),
            token,
            userId: id,
            expiresAt: new Date(Date.now() + 7 * 86_400_000),
        },
    });
    const signed = `${token}.${await makeSignature(token, getEnv().BETTER_AUTH_SECRET)}`;
    return {
        id,
        name,
        headers: {
            cookie: `${AUTH_COOKIE_PREFIX}.session_token=${encodeURIComponent(signed)}`,
        },
    };
}

export async function cleanupUsers(): Promise<void> {
    const ids = createdUserIds.splice(0);
    if (ids.length === 0) return;
    await getPrisma().user.deleteMany({ where: { id: { in: ids } } });
}

// ─── Daily pages ──────────────────────────────────────────────────────────────

const FIXTURE_TITLE = "Tour Eiffel";

export const FIXTURE_SECTIONS: WikiSection[] = [
    {
        title: FIXTURE_TITLE,
        content:
            "La tour Eiffel est une tour de fer puddlé de trois cents mètres située à Paris.",
    },
    {
        title: "Histoire",
        content: "Construite par Gustave Eiffel pour l'Exposition universelle.",
    },
];

export interface FixturePage {
    dayKey: string;
    title?: string;
    sections?: WikiSection[];
    images?: string[];
}

const createdPageDates: Date[] = [];

/** Writes the page of `dayKey`, replacing any left over by an interrupted run. */
export async function createDailyPage(fixture: FixturePage): Promise<number> {
    const prisma = getPrisma();
    const date = dayKeyToDate(fixture.dayKey);
    await prisma.dailyWikiPage.deleteMany({ where: { date } });
    const title = fixture.title ?? FIXTURE_TITLE;
    const page = await prisma.dailyWikiPage.create({
        data: {
            title,
            url: `https://fr.wikipedia.org/wiki/${encodeURIComponent(title)}`,
            sections: (fixture.sections ?? FIXTURE_SECTIONS).map((s) => ({
                ...s,
            })),
            images: fixture.images ?? [],
            date,
        },
    });
    createdPageDates.push(date);
    return page.id;
}

export async function cleanupDailyPages(): Promise<void> {
    const dates = createdPageDates.splice(0);
    if (dates.length === 0) return;
    await getPrisma().dailyWikiPage.deleteMany({
        where: { date: { in: dates } },
    });
}

/**
 * Moves the clock to noon (Paris) of a far-future day, so that the suite plays its own daily
 * page and never the one of the developer's database.
 */
export function travelTo(dayKey: string): void {
    setSystemTime(new Date(`${dayKey}T11:00:00.000Z`));
}

export function travelBack(): void {
    setSystemTime();
}
