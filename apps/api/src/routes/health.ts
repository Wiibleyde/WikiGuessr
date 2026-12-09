import { getPrisma } from "@wikiguessr/db/client";
import { Elysia } from "elysia";

export const healthRoutes = new Elysia({ name: "wikiguessr/health" })
    .get("/health", () => ({ status: "ok" as const }))
    .get("/ready", async ({ status }) => {
        try {
            await getPrisma().$queryRaw`SELECT 1`;
            return { status: "ok" as const };
        } catch {
            return status(503, { error: "Base de données indisponible" });
        }
    });
