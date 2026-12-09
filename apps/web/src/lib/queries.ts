import { queryOptions } from "@tanstack/react-query";
import type { LeaderboardCategoryId } from "@wikiguessr/shared/leaderboard";
import { apiFetch } from "./api/client";
import {
    fetchAuthConfig,
    fetchGame,
    fetchHistoric,
    fetchHistoricDates,
    fetchLeaderboardCategory,
    fetchProfileStats,
    fetchTodayLeaderboard,
    fetchYesterday,
} from "./api/endpoints";

export interface SessionUser {
    id: string;
    name: string;
    image: string | null;
}

interface SessionResponse {
    user: { id: string; name: string; image?: string | null };
}

export const sessionQueryKey = ["session"] as const;

// Signed out is an answer, not an error: a null body (or a failed request) renders the guest UI
// rather than an error boundary.
export const sessionQueryOptions = queryOptions({
    queryKey: sessionQueryKey,
    queryFn: async (): Promise<SessionUser | null> => {
        try {
            const data = await apiFetch<SessionResponse | null>(
                "/auth/get-session",
            );
            if (!data?.user) return null;
            return {
                id: data.user.id,
                name: data.user.name,
                image: data.user.image ?? null,
            };
        } catch {
            return null;
        }
    },
    staleTime: 5 * 60_000,
});

export const authConfigQueryOptions = queryOptions({
    queryKey: ["auth-config"],
    queryFn: fetchAuthConfig,
    staleTime: Number.POSITIVE_INFINITY,
});

export const gameQueryKey = ["game"] as const;

export const gameQueryOptions = queryOptions({
    queryKey: gameQueryKey,
    queryFn: fetchGame,
    staleTime: 5 * 60_000,
});

export const yesterdayQueryOptions = queryOptions({
    queryKey: ["game", "yesterday"],
    queryFn: fetchYesterday,
    staleTime: 60 * 60_000,
});

export const todayLeaderboardQueryOptions = queryOptions({
    queryKey: ["leaderboard", "today"],
    queryFn: fetchTodayLeaderboard,
    staleTime: 60_000,
});

export const LEADERBOARD_PER_PAGE = 5;

export const leaderboardCategoryQueryOptions = (
    category: LeaderboardCategoryId,
    page: number,
) =>
    queryOptions({
        queryKey: ["leaderboard", "category", category, page],
        queryFn: () =>
            fetchLeaderboardCategory(category, page, LEADERBOARD_PER_PAGE),
        staleTime: 5 * 60_000,
    });

export const HISTORIC_PER_PAGE = 5;

export const historicQueryOptions = (page: number, date: string | undefined) =>
    queryOptions({
        queryKey: ["historic", "paginated", page, date ?? null],
        queryFn: () => fetchHistoric(page, HISTORIC_PER_PAGE, date),
        staleTime: 5 * 60_000,
    });

export const historicDatesQueryOptions = queryOptions({
    queryKey: ["historic", "dates"],
    queryFn: fetchHistoricDates,
    staleTime: 60 * 60_000,
});

export const profileStatsQueryOptions = (userId: string) =>
    queryOptions({
        queryKey: ["profile", "stats", userId],
        queryFn: fetchProfileStats,
        staleTime: 60_000,
    });
