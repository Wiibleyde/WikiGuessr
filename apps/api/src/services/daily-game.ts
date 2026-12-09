import {
    type DailyWikiPageModel as DailyWikiPage,
    getPrisma,
} from "@wikiguessr/db/client";
import type { WikiSection } from "@wikiguessr/shared/wiki";
import { buildGameIndex, type GameIndex } from "#api/game/engine";
import { HttpError } from "#api/http/errors";
import { errorFields, log } from "#api/http/logger";
import { dayKeyToDate, gameDayKey, shiftDayKey } from "#api/services/game-day";
import { fetchRandomWikiPage } from "#api/services/wiki";

export interface DailyGame {
    dayKey: string;
    page: DailyWikiPage;
    index: GameIndex;
}

let current: DailyGame | null = null;
let pending: { dayKey: string; promise: Promise<DailyGame> } | null = null;

export const DAILY_PAGE_UNAVAILABLE_MESSAGE =
    "L'article du jour est indisponible, réessayez dans un instant";

async function loadOrCreatePage(dayKey: string): Promise<DailyWikiPage> {
    const prisma = getPrisma();
    const date = dayKeyToDate(dayKey);
    const existing = await prisma.dailyWikiPage.findUnique({ where: { date } });
    if (existing) return existing;
    const wikiPage = await fetchRandomWikiPage();
    // Another instance (or a boot racing the cron) may have created it meanwhile: first one wins.
    const page = await prisma.dailyWikiPage.upsert({
        where: { date },
        update: {},
        create: {
            title: wikiPage.title,
            url: wikiPage.url,
            sections: wikiPage.sections.map((s) => ({
                title: s.title,
                content: s.content,
            })),
            images: wikiPage.images,
            date,
        },
    });
    log("info", "daily page ready", { dayKey, title: page.title });
    return page;
}

async function loadDailyGame(dayKey: string): Promise<DailyGame> {
    const page = await loadOrCreatePage(dayKey);
    const index = buildGameIndex({
        title: page.title,
        sections: page.sections as unknown as WikiSection[],
        images: page.images,
        date: dayKey,
    });
    return { dayKey, page, index };
}

/**
 * Today's page and its game index, fetched from Wikipedia on the first call of the day. One
 * load at a time: concurrent callers share it, and a failure is retried by the next caller.
 */
export async function getDailyGame(): Promise<DailyGame> {
    const dayKey = gameDayKey();
    if (current?.dayKey === dayKey) return current;
    let load = pending?.dayKey === dayKey ? pending.promise : undefined;
    if (!load) {
        const promise = loadDailyGame(dayKey);
        load = promise;
        pending = { dayKey, promise };
        promise.then(
            (game) => {
                if (pending?.promise === promise) pending = null;
                if (game.dayKey === gameDayKey()) current = game;
            },
            () => {
                if (pending?.promise === promise) pending = null;
            },
        );
    }
    try {
        return await load;
    } catch (error) {
        log("error", "daily page unavailable", {
            dayKey,
            ...errorFields(error),
        });
        throw new HttpError(503, DAILY_PAGE_UNAVAILABLE_MESSAGE);
    }
}

/** Boot and midnight: make sure today's page exists, without failing the caller. */
export async function warmDailyGame(): Promise<void> {
    try {
        await getDailyGame();
        await getYesterdayTitle();
    } catch {
        // Logged by getDailyGame; the next /game request retries.
    }
}

let yesterday: { dayKey: string; title: string | null } | null = null;

export async function getYesterdayTitle(): Promise<string | null> {
    const dayKey = gameDayKey();
    if (yesterday?.dayKey === dayKey) return yesterday.title;
    const page = await getPrisma().dailyWikiPage.findUnique({
        where: { date: dayKeyToDate(shiftDayKey(dayKey, -1)) },
        select: { title: true },
    });
    yesterday = { dayKey, title: page?.title ?? null };
    return yesterday.title;
}
