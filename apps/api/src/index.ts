import { disconnectPrisma } from "@wikiguessr/db/client";
import { app } from "#api/app";
import { getEnv } from "#api/env";
import { initEngine } from "#api/game/engine";
import { errorFields, log } from "#api/http/logger";
import { warmDailyGame } from "#api/services/daily-game";
import { startScheduler } from "#api/services/scheduler";

const SHUTDOWN_TIMEOUT_MS = 10_000;

const env = getEnv();

await initEngine(env.EMBEDDINGS_PATH);

app.listen({ hostname: "0.0.0.0", port: env.PORT });
log("info", "WikiGuessr API listening", {
    url: `http://localhost:${env.PORT}/api`,
});

// Not awaited: Wikipedia being down must not keep the API from serving the rest; /game retries.
void warmDailyGame();
const stopScheduler = startScheduler(env.GAME_TIMEZONE);

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    log("info", "shutting down", { signal });
    // Forced stop: an idle lobby socket would keep a graceful stop pending until SIGKILL.
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
    stopScheduler();
    try {
        await app.stop(true);
        await disconnectPrisma();
    } catch (error) {
        log("error", "shutdown failed", errorFields(error));
        process.exit(1);
    }
    process.exit(0);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => void shutdown(signal));
}
