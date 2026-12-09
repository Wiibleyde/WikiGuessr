import { Elysia } from "elysia";
import { errorEnvelope } from "#api/http/errors";
import { requestGuards } from "#api/http/guards";
import { coopSocketRoutes } from "#api/realtime/coop-socket";
import { authRoutes } from "#api/routes/auth";
import { coopRoutes } from "#api/routes/coop";
import { gameRoutes } from "#api/routes/game";
import { healthRoutes } from "#api/routes/health";
import { pushRoutes } from "#api/routes/push";
import {
    historicRoutes,
    leaderboardRoutes,
    profileRoutes,
} from "#api/routes/stats";

// Routes keep their /api prefix: Caddy forwards /api/* untouched, and so does
// the web dev server, so the browser sees a single origin.
const apiRoutes = new Elysia({ prefix: "/api" })
    .use(healthRoutes)
    .use(authRoutes)
    .use(gameRoutes)
    .use(historicRoutes)
    .use(leaderboardRoutes)
    .use(profileRoutes)
    .use(coopRoutes)
    .use(pushRoutes)
    .use(coopSocketRoutes);

export const app = new Elysia()
    .use(errorEnvelope)
    .use(requestGuards)
    .use(apiRoutes);

export type App = typeof app;
