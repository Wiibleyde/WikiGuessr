import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { getPrisma } from "@wikiguessr/db/client";
import type {
    HistoricDatesResponse,
    PaginatedHistoricResponse,
} from "@wikiguessr/shared/historic";
import type {
    LeaderboardEntry,
    LeaderboardResponse,
    PaginatedLeaderboardCategoryData,
} from "@wikiguessr/shared/leaderboard";
import type { ProfileStats } from "@wikiguessr/shared/profile";
import { longestStreak } from "#api/services/leaderboard";
import { currentStreak } from "#api/services/profile";
import {
    cleanupDailyPages,
    cleanupUsers,
    createDailyPage,
    createUser,
    isDatabaseReachable,
    send,
    type TestUser,
    travelBack,
    travelTo,
} from "./helpers";

const connected = await isDatabaseReachable();

const TODAY = "2099-04-20";
const PAST = ["2099-04-17", "2099-04-18", "2099-04-19"];

function entryOf(
    entries: LeaderboardEntry[],
    user: TestUser,
): LeaderboardEntry | undefined {
    return entries.find((entry) => entry.userId === user.id);
}

test("longestStreak finds the longest run of consecutive days", () => {
    expect(longestStreak([5])).toEqual({ length: 1, from: 5, to: 5 });
    expect(longestStreak([1, 2, 4, 5, 6, 9])).toEqual({
        length: 3,
        from: 4,
        to: 6,
    });
    expect(longestStreak([1, 2, 5, 6])).toEqual({ length: 2, from: 1, to: 2 });
});

test("currentStreak counts back from today, or from yesterday while today is open", () => {
    const today = "2099-03-01";
    const streak = (...days: string[]): number =>
        currentStreak(new Set(days), today);
    expect(streak()).toBe(0);
    expect(streak(today)).toBe(1);
    expect(streak("2099-02-27", "2099-02-28", today)).toBe(3);
    expect(streak("2099-02-27", "2099-02-28")).toBe(2);
    expect(streak("2099-02-26", "2099-02-27")).toBe(0);
    expect(streak("2099-02-27", today)).toBe(1);
});

describe.skipIf(!connected)("historic, leaderboard and profile", () => {
    let streaker: TestUser;
    let casual: TestUser;
    let todayWinner: TestUser;
    const pageIds: number[] = [];

    beforeAll(async () => {
        travelTo(TODAY);
        for (const [i, dayKey] of PAST.entries()) {
            pageIds.push(
                await createDailyPage({ dayKey, title: `Page passée ${i}` }),
            );
        }
        pageIds.push(await createDailyPage({ dayKey: TODAY }));
        streaker = await createUser("streaker");
        casual = await createUser("casual");
        todayWinner = await createUser("today");
        const prisma = getPrisma();
        await prisma.gameResult.createMany({
            data: [
                ...PAST.map((_, i) => ({
                    userId: streaker.id,
                    dailyWikiPageId: pageIds[i] as number,
                    guessCount: 10 + i,
                    hintsUsed: i === 0 ? 1 : 0,
                    won: true,
                })),
                {
                    userId: casual.id,
                    dailyWikiPageId: pageIds[2] as number,
                    guessCount: 7,
                    hintsUsed: 0,
                    won: true,
                },
                {
                    userId: todayWinner.id,
                    dailyWikiPageId: pageIds[3] as number,
                    guessCount: 3,
                    hintsUsed: 0,
                    won: true,
                },
            ],
        });
    });

    afterAll(async () => {
        await cleanupUsers();
        await cleanupDailyPages();
        travelBack();
    });

    test("GET /historic/paginated lists past days newest first, today hidden", async () => {
        const { status, body } = await send<PaginatedHistoricResponse>(
            "GET",
            "/api/historic/paginated?page=1&perPage=2",
        );
        expect(status).toBe(200);
        expect(body.entries.map((e) => e.date)).toEqual([
            "2099-04-19",
            "2099-04-18",
        ]);
        expect(body.entries[0]).toMatchObject({
            title: "Page passée 2",
            resolvedCount: 2,
        });
        expect(body.pagination.page).toBe(1);
        expect(body.pagination.totalPages).toBe(
            Math.ceil(body.pagination.total / 2),
        );
    });

    test("GET /historic/paginated filters on one day, never today", async () => {
        const day = await send<PaginatedHistoricResponse>(
            "GET",
            "/api/historic/paginated?date=2099-04-18",
        );
        expect(day.body.entries.map((e) => e.title)).toEqual(["Page passée 1"]);
        expect(day.body.pagination).toEqual({
            total: 1,
            page: 1,
            perPage: 5,
            totalPages: 1,
        });

        const today = await send<PaginatedHistoricResponse>(
            "GET",
            `/api/historic/paginated?date=${TODAY}`,
        );
        expect(today.body.entries).toEqual([]);

        expect(
            (await send("GET", "/api/historic/paginated?date=18-04-2099"))
                .status,
        ).toBe(400);
        expect(
            (await send("GET", "/api/historic/paginated?perPage=51")).status,
        ).toBe(400);
    });

    test("GET /historic/dates lists past game days only", async () => {
        const { body } = await send<HistoricDatesResponse>(
            "GET",
            "/api/historic/dates",
        );
        expect(body.dates.slice(0, 3)).toEqual([
            "2099-04-19",
            "2099-04-18",
            "2099-04-17",
        ]);
        expect(body.dates).not.toContain(TODAY);
    });

    test("GET /leaderboard computes every category", async () => {
        const { body } = await send<LeaderboardResponse>(
            "GET",
            "/api/leaderboard",
        );
        const byId = new Map(
            body.categories.map((c) => [c.meta.id, c.entries]),
        );
        expect([...byId.keys()]).toEqual([
            "daily",
            "win-streak",
            "best-guess",
            "most-wins",
        ]);

        expect(byId.get("daily")?.map((e) => e.userId)).toEqual([
            todayWinner.id,
        ]);
        expect(entryOf(byId.get("win-streak") ?? [], streaker)).toMatchObject({
            value: 3,
            detail: "du 17/04 au 19/04",
        });
        expect(entryOf(byId.get("most-wins") ?? [], streaker)?.value).toBe(3);
        // 10 guesses + 1 hint (20) = 30 loses to 11 guesses without one.
        expect(entryOf(byId.get("best-guess") ?? [], streaker)).toMatchObject({
            value: 11,
            detail: "Page passée 1 (18/04/2099)",
        });
        expect(entryOf(byId.get("best-guess") ?? [], casual)?.value).toBe(7);
        // Today's page is still being played: its title must not leak.
        expect(
            entryOf(byId.get("best-guess") ?? [], todayWinner),
        ).toMatchObject({ value: 3, detail: "Article du jour" });
    });

    test("GET /leaderboard/category paginates with global ranks", async () => {
        const first = await send<PaginatedLeaderboardCategoryData>(
            "GET",
            "/api/leaderboard/category?category=most-wins&page=1&perPage=1",
        );
        expect(first.status).toBe(200);
        expect(first.body.meta.id).toBe("most-wins");
        expect(first.body.entries).toHaveLength(1);
        const { total, totalPages } = first.body.pagination;
        expect(total).toBeGreaterThanOrEqual(2);
        expect(totalPages).toBe(total);

        const second = await send<PaginatedLeaderboardCategoryData>(
            "GET",
            "/api/leaderboard/category?category=most-wins&page=2&perPage=1",
        );
        expect(second.body.entries[0]?.rank).toBe(2);

        // Past the end: clamped to the last page.
        const beyond = await send<PaginatedLeaderboardCategoryData>(
            "GET",
            `/api/leaderboard/category?category=most-wins&page=${total + 5}&perPage=1`,
        );
        expect(beyond.body.pagination.page).toBe(totalPages);
        expect(beyond.body.entries[0]?.rank).toBe(total);

        expect(
            (await send("GET", "/api/leaderboard/category?category=unknown"))
                .status,
        ).toBe(400);
    });

    test("GET /profile/stats summarises the signed-in player's games", async () => {
        const { status, body } = await send<ProfileStats>(
            "GET",
            "/api/profile/stats",
            undefined,
            streaker.headers,
        );
        expect(status).toBe(200);
        expect(body).toMatchObject({
            totalGames: 3,
            totalWins: 3,
            winRate: 100,
            averageGuesses: 11,
            averageHints: 0.3,
            currentStreak: 3,
        });
        expect(body.results.map((r) => r.date).sort()).toEqual(PAST);
        expect(body.results.find((r) => r.date === "2099-04-17")).toMatchObject(
            {
                articleTitle: "Page passée 0",
                guessCount: 10,
                hintsUsed: 1,
                won: true,
            },
        );
    });
});
