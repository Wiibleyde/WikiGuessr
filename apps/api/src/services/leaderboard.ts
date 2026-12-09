import { getPrisma } from "@wikiguessr/db/client";
import { HINT_PENALTY } from "@wikiguessr/shared/constants";
import type {
    LeaderboardCategoryData,
    LeaderboardCategoryId,
    LeaderboardCategoryMeta,
    LeaderboardEntry,
    PaginatedLeaderboardCategoryData,
} from "@wikiguessr/shared/leaderboard";
import { getDailyGame } from "#api/services/daily-game";
import { dateToDayKey, gameDayKey } from "#api/services/game-day";

const LEADERBOARD_LIMIT = 20;
export const TODAY_LEADERBOARD_SIZE = 10;

const DAY_MS = 86_400_000;

export const LEADERBOARD_CATEGORIES: readonly LeaderboardCategoryMeta[] = [
    {
        id: "daily",
        label: "Classement du jour",
        description: "Les premiers à avoir trouvé l'article du jour",
        icon: "📅",
        valueLabel: "essais",
        sortOrder: "asc",
    },
    {
        id: "win-streak",
        label: "Meilleure série",
        description:
            "Le plus grand nombre de jours consécutifs avec une victoire",
        icon: "🔥",
        valueLabel: "jours",
        sortOrder: "desc",
    },
    {
        id: "best-guess",
        label: "Meilleure performance",
        description: "Le meilleur score (essais + pénalités d'indices)",
        icon: "🎯",
        valueLabel: "score",
        sortOrder: "asc",
    },
    {
        id: "most-wins",
        label: "Plus de victoires",
        description: "Le plus grand nombre total de victoires",
        icon: "🏆",
        valueLabel: "victoires",
        sortOrder: "desc",
    },
];

// Game days are stored as UTC midnights: formatted in UTC, they stay the day they name.
const shortDate = new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
});
const longDate = new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
});

function plural(count: number, word: string): string {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
}

type Unranked = Omit<LeaderboardEntry, "rank">;

// Arrival order, like the rank the victory banner shows.
async function computeDaily(): Promise<Unranked[]> {
    const { page } = await getDailyGame();
    const results = await getPrisma().gameResult.findMany({
        where: { dailyWikiPageId: page.id, won: true },
        select: {
            userId: true,
            guessCount: true,
            hintsUsed: true,
            user: { select: { name: true, image: true } },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return results.map((r) => ({
        userId: r.userId,
        name: r.user.name,
        image: r.user.image,
        value: r.guessCount,
        detail: r.hintsUsed > 0 ? plural(r.hintsUsed, "indice") : undefined,
    }));
}

interface Streak {
    length: number;
    from: number;
    to: number;
}

/** Longest run of consecutive days in `days` (sorted, distinct day numbers); first one wins ties. */
export function longestStreak(days: number[]): Streak {
    let best: Streak = { length: 0, from: 0, to: 0 };
    let start = 0;
    for (let i = 0; i < days.length; i++) {
        const current = days[i] as number;
        if (i > 0 && current - (days[i - 1] as number) !== 1) start = i;
        const length = i - start + 1;
        if (length > best.length) {
            best = { length, from: days[start] as number, to: current };
        }
    }
    return best;
}

async function computeWinStreak(): Promise<Unranked[]> {
    const results = await getPrisma().gameResult.findMany({
        where: { won: true },
        select: {
            userId: true,
            user: { select: { name: true, image: true } },
            dailyWikiPage: { select: { date: true } },
        },
    });
    const byUser = new Map<
        string,
        { name: string; image: string | null; days: Set<number> }
    >();
    for (const r of results) {
        let entry = byUser.get(r.userId);
        if (!entry) {
            entry = { name: r.user.name, image: r.user.image, days: new Set() };
            byUser.set(r.userId, entry);
        }
        entry.days.add(Math.floor(r.dailyWikiPage.date.getTime() / DAY_MS));
    }
    const entries: Unranked[] = [];
    for (const [userId, data] of byUser) {
        const streak = longestStreak([...data.days].sort((a, b) => a - b));
        entries.push({
            userId,
            name: data.name,
            image: data.image,
            value: streak.length,
            detail:
                streak.length > 1
                    ? `du ${shortDate.format(streak.from * DAY_MS)} au ${shortDate.format(streak.to * DAY_MS)}`
                    : undefined,
        });
    }
    return entries.sort((a, b) => b.value - a.value);
}

export const TODAY_ARTICLE_LABEL = "Article du jour";

async function computeBestGuess(): Promise<Unranked[]> {
    const results = await getPrisma().gameResult.findMany({
        where: { won: true },
        select: {
            userId: true,
            guessCount: true,
            hintsUsed: true,
            user: { select: { name: true, image: true } },
            dailyWikiPage: { select: { title: true, date: true } },
        },
        orderBy: [{ dailyWikiPage: { date: "asc" } }, { id: "asc" }],
    });
    const today = gameDayKey();
    const best = new Map<string, Unranked>();
    for (const r of results) {
        const score = r.guessCount + r.hintsUsed * HINT_PENALTY;
        const existing = best.get(r.userId);
        if (existing && existing.value <= score) continue;
        // Today's title would hand the answer to everyone still playing.
        const day =
            dateToDayKey(r.dailyWikiPage.date) === today
                ? TODAY_ARTICLE_LABEL
                : `${r.dailyWikiPage.title} (${longDate.format(r.dailyWikiPage.date)})`;
        best.set(r.userId, {
            userId: r.userId,
            name: r.user.name,
            image: r.user.image,
            value: score,
            detail:
                r.hintsUsed > 0
                    ? `${day} — ${plural(r.guessCount, "essai")} + ${plural(r.hintsUsed, "indice")}`
                    : day,
        });
    }
    return [...best.values()].sort((a, b) => a.value - b.value);
}

async function computeMostWins(): Promise<Unranked[]> {
    const prisma = getPrisma();
    const counts = await prisma.gameResult.groupBy({
        by: ["userId"],
        where: { won: true },
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
    });
    const users = await prisma.user.findMany({
        where: { id: { in: counts.map((c) => c.userId) } },
        select: { id: true, name: true, image: true },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return counts.map((c) => {
        const user = byId.get(c.userId);
        return {
            userId: c.userId,
            name: user?.name ?? "Inconnu",
            image: user?.image ?? null,
            value: c._count.id,
        };
    });
}

const COMPUTERS: Record<LeaderboardCategoryId, () => Promise<Unranked[]>> = {
    daily: computeDaily,
    "win-streak": computeWinStreak,
    "best-guess": computeBestGuess,
    "most-wins": computeMostWins,
};

function ranked(entries: Unranked[], offset: number): LeaderboardEntry[] {
    return entries.map((entry, i) => ({ rank: offset + i + 1, ...entry }));
}

function metaOf(id: LeaderboardCategoryId): LeaderboardCategoryMeta {
    const meta = LEADERBOARD_CATEGORIES.find((c) => c.id === id);
    if (!meta) throw new Error(`unknown leaderboard category ${id}`);
    return meta;
}

export async function getLeaderboard(): Promise<LeaderboardCategoryData[]> {
    return Promise.all(
        LEADERBOARD_CATEGORIES.map(async (meta) => ({
            meta,
            entries: ranked(
                (await COMPUTERS[meta.id]()).slice(0, LEADERBOARD_LIMIT),
                0,
            ),
        })),
    );
}

export async function getLeaderboardCategory(
    id: LeaderboardCategoryId,
    page: number,
    perPage: number,
): Promise<PaginatedLeaderboardCategoryData> {
    const all = await COMPUTERS[id]();
    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * perPage;
    return {
        meta: metaOf(id),
        entries: ranked(all.slice(start, start + perPage), start),
        pagination: { total, page: safePage, perPage, totalPages },
    };
}

export async function getTodayLeaderboard(): Promise<LeaderboardCategoryData> {
    const all = await computeDaily();
    return {
        meta: metaOf("daily"),
        entries: ranked(all.slice(0, TODAY_LEADERBOARD_SIZE), 0),
    };
}
