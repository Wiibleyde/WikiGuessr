import { Cron } from "croner";
import { getEnv } from "#api/env";
import { errorFields, log } from "#api/http/logger";
import { evictIdleIndexes, purgeStaleLobbies } from "#api/services/coop";
import { warmDailyGame } from "#api/services/daily-game";
import { isPushEnabled, sendDailyReminder } from "#api/services/push";

const REMINDER_ATTEMPTS = 3;
const REMINDER_RETRY_MS = 5 * 60_000;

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

// The reminder waits for today's page: Wikipedia down at midnight and still down now means a
// few retries, then no reminder rather than one announcing a missing article.
async function runReminder(): Promise<void> {
    for (let attempt = 1; attempt <= REMINDER_ATTEMPTS; attempt++) {
        try {
            await sendDailyReminder();
            return;
        } catch (error) {
            log("error", "daily reminder failed", {
                attempt,
                ...errorFields(error),
            });
            if (attempt < REMINDER_ATTEMPTS) await Bun.sleep(REMINDER_RETRY_MS);
        }
    }
}

/**
 * Midnight in the game timezone: today's page, then the co-op data nobody played for 48 h.
 * REMINDER_TIME (same timezone): the daily push reminder, when VAPID keys are set.
 */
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
    const [hour, minute] = getEnv().REMINDER_TIME.split(":").map(Number);
    const reminder = isPushEnabled()
        ? new Cron(
              `${minute} ${hour} * * *`,
              { timezone: timeZone, protect: true },
              runReminder,
          )
        : null;
    return () => {
        midnight.stop();
        hourly.stop();
        reminder?.stop();
    };
}
