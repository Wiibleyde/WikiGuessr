import { getPrisma } from "@wikiguessr/db/client";
import type { ProfileStats } from "@wikiguessr/shared/profile";
import { dateToDayKey, gameDayKey, shiftDayKey } from "#api/services/game-day";

function roundTenth(value: number): number {
    return Math.round(value * 10) / 10;
}

/** Today not being won yet does not break the streak: the player still has until midnight. */
export function currentStreak(
    wonDays: ReadonlySet<string>,
    today: string,
): number {
    let day = wonDays.has(today) ? today : shiftDayKey(today, -1);
    let length = 0;
    while (wonDays.has(day)) {
        length++;
        day = shiftDayKey(day, -1);
    }
    return length;
}

export async function getProfileStats(userId: string): Promise<ProfileStats> {
    const results = await getPrisma().gameResult.findMany({
        where: { userId },
        include: { dailyWikiPage: { select: { date: true, title: true } } },
        orderBy: { createdAt: "desc" },
    });
    const totalGames = results.length;
    let totalWins = 0;
    let guesses = 0;
    let hints = 0;
    const wonDays = new Set<string>();
    for (const result of results) {
        if (result.won) {
            totalWins++;
            wonDays.add(dateToDayKey(result.dailyWikiPage.date));
        }
        guesses += result.guessCount;
        hints += result.hintsUsed;
    }
    return {
        totalGames,
        totalWins,
        winRate:
            totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0,
        averageGuesses: totalGames > 0 ? roundTenth(guesses / totalGames) : 0,
        averageHints: totalGames > 0 ? roundTenth(hints / totalGames) : 0,
        currentStreak: currentStreak(wonDays, gameDayKey()),
        results: results.map((result) => ({
            id: result.id,
            guessCount: result.guessCount,
            hintsUsed: result.hintsUsed,
            won: result.won,
            createdAt: result.createdAt.toISOString(),
            date: dateToDayKey(result.dailyWikiPage.date),
            articleTitle: result.dailyWikiPage.title,
        })),
    };
}
