import { Cron } from "croner";
import { errorFields, log } from "#api/http/logger";
import { evictIdleIndexes, purgeStaleLobbies } from "#api/services/coop";
import { warmDailyGame } from "#api/services/daily-game";

async function runMidnight(): Promise<void> {
    await warmDailyGame();
    try {
        const purged = await purgeStaleLobbies();
        evictIdleIndexes();
        log("info", "coop purge done", { purged });
    } catch (error) {
        log("error", "coop purge failed", errorFields(error));
    }
}

/** Midnight in the game timezone: today's page, then the co-op data nobody played for 48 h. */
export function startScheduler(timeZone: string): () => void {
    const midnight = new Cron(
        "0 0 * * *",
        { timezone: timeZone, protect: true },
        runMidnight,
    );
    // Idle co-op indexes also go during the day: a busy evening must not pile them up.
    const hourly = new Cron("0 * * * *", { protect: true }, () =>
        evictIdleIndexes(),
    );
    return () => {
        midnight.stop();
        hourly.stop();
    };
}
