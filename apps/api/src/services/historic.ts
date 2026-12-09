import { getPrisma } from "@wikiguessr/db/client";
import type {
    HistoricDatesResponse,
    PaginatedHistoricResponse,
} from "@wikiguessr/shared/historic";
import { dateToDayKey, dayKeyToDate, gameDayKey } from "#api/services/game-day";

export interface HistoricQuery {
    page: number;
    perPage: number;
    /** `YYYY-MM-DD`: only that day, if it is before today. */
    date?: string;
}

/** Past pages, newest first; today's stays hidden while it is being played. */
export async function getHistoricPage(
    query: HistoricQuery,
): Promise<PaginatedHistoricResponse> {
    const prisma = getPrisma();
    const today = dayKeyToDate(gameDayKey());
    const where =
        query.date === undefined
            ? { date: { lt: today } }
            : { date: { equals: dayKeyToDate(query.date), lt: today } };
    const [rows, total] = await prisma.$transaction([
        prisma.dailyWikiPage.findMany({
            where,
            orderBy: { date: "desc" },
            skip: (query.page - 1) * query.perPage,
            take: query.perPage,
            select: {
                id: true,
                title: true,
                date: true,
                url: true,
                _count: { select: { gameResults: { where: { won: true } } } },
            },
        }),
        prisma.dailyWikiPage.count({ where }),
    ]);
    return {
        entries: rows.map((row) => ({
            id: row.id,
            title: row.title,
            date: dateToDayKey(row.date),
            url: row.url,
            resolvedCount: row._count.gameResults,
        })),
        pagination: {
            total,
            page: query.page,
            perPage: query.perPage,
            totalPages: Math.max(1, Math.ceil(total / query.perPage)),
        },
    };
}

export async function getHistoricDates(): Promise<HistoricDatesResponse> {
    const rows = await getPrisma().dailyWikiPage.findMany({
        where: { date: { lt: dayKeyToDate(gameDayKey()) } },
        select: { date: true },
        orderBy: { date: "desc" },
    });
    return { dates: rows.map((row) => dateToDayKey(row.date)) };
}
