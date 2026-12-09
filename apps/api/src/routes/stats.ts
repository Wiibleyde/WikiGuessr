import type { LeaderboardResponse } from "@wikiguessr/shared/leaderboard";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "#api/auth/plugin";
import { getHistoricDates, getHistoricPage } from "#api/services/historic";
import {
    getLeaderboard,
    getLeaderboardCategory,
    getTodayLeaderboard,
} from "#api/services/leaderboard";
import { getProfileStats } from "#api/services/profile";

const page = z.coerce.number().int().min(1, "Page invalide").default(1);
const perPage = z.coerce
    .number()
    .int()
    .min(1, "Taille de page invalide")
    .max(50, "Taille de page invalide")
    .default(5);

export const historicRoutes = new Elysia({
    name: "wikiguessr/historic",
    prefix: "/historic",
})
    .get("/paginated", ({ query }) => getHistoricPage(query), {
        query: z.object({
            page,
            perPage,
            date: z.iso.date("Date invalide").optional(),
        }),
    })
    .get("/dates", () => getHistoricDates());

export const leaderboardRoutes = new Elysia({
    name: "wikiguessr/leaderboard",
    prefix: "/leaderboard",
})
    .get(
        "/",
        async (): Promise<LeaderboardResponse> => ({
            categories: await getLeaderboard(),
        }),
    )
    .get(
        "/category",
        ({ query }) =>
            getLeaderboardCategory(query.category, query.page, query.perPage),
        {
            query: z.object({
                category: z.enum([
                    "daily",
                    "win-streak",
                    "best-guess",
                    "most-wins",
                ]),
                page,
                perPage,
            }),
        },
    )
    .get("/today", () => getTodayLeaderboard());

export const profileRoutes = new Elysia({
    name: "wikiguessr/profile",
    prefix: "/profile",
})
    .use(authPlugin)
    .get("/stats", ({ user }) => getProfileStats(user.id), { auth: true });
