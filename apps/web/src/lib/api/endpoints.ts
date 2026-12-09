import type {
    CoopGuessResponse,
    CoopJoinResponse,
    CoopLobbyState,
} from "@wikiguessr/shared/coop";
import type {
    CompleteGameResponse,
    GameCache,
    GameStateResponse,
    GuessResult,
    HintResponse,
    MaskedArticle,
    RevealResponse,
    YesterdayResponse,
} from "@wikiguessr/shared/game";
import type {
    HistoricDatesResponse,
    PaginatedHistoricResponse,
} from "@wikiguessr/shared/historic";
import type {
    LeaderboardCategoryData,
    LeaderboardCategoryId,
    PaginatedLeaderboardCategoryData,
} from "@wikiguessr/shared/leaderboard";
import type { ProfileStats } from "@wikiguessr/shared/profile";
import type {
    PushConfigResponse,
    PushSubscribeRequest,
} from "@wikiguessr/shared/push";
import { apiFetch } from "./client";

function query(params: Record<string, string | number | undefined>): string {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined) search.set(key, String(value));
    }
    const text = search.toString();
    return text ? `?${text}` : "";
}

// ─── Daily game ───────────────────────────────────────────────────────────────

export const fetchGame = (): Promise<MaskedArticle> =>
    apiFetch<MaskedArticle>("/game");

export const fetchYesterday = (): Promise<YesterdayResponse> =>
    apiFetch<YesterdayResponse>("/game/yesterday");

export const postGuess = (word: string): Promise<GuessResult> =>
    apiFetch<GuessResult>("/game/guess", { method: "POST", body: { word } });

export const fetchGameState = (): Promise<GameStateResponse> =>
    apiFetch<GameStateResponse>("/game/state");

export const saveGameState = (state: GameCache): Promise<{ success: true }> =>
    apiFetch<{ success: true }>("/game/state", { method: "POST", body: state });

export const postComplete = (body: {
    guessCount: number;
    guessedWords: string[];
    hintsUsed: number;
}): Promise<CompleteGameResponse> =>
    apiFetch<CompleteGameResponse>("/game/complete", { method: "POST", body });

export const postReveal = (words: string[]): Promise<RevealResponse> =>
    apiFetch<RevealResponse>("/game/reveal", {
        method: "POST",
        body: { words },
    });

export const postHint = (body: {
    hintIndex: number;
    guessCount: number;
    won?: boolean;
}): Promise<HintResponse> =>
    apiFetch<HintResponse>("/game/hint", { method: "POST", body });

// ─── Historic, leaderboard, profile ───────────────────────────────────────────

export const fetchHistoric = (
    page: number,
    perPage: number,
    date?: string,
): Promise<PaginatedHistoricResponse> =>
    apiFetch<PaginatedHistoricResponse>(
        `/historic/paginated${query({ page, perPage, date })}`,
    );

export const fetchHistoricDates = (): Promise<HistoricDatesResponse> =>
    apiFetch<HistoricDatesResponse>("/historic/dates");

export const fetchLeaderboardCategory = (
    category: LeaderboardCategoryId,
    page: number,
    perPage: number,
): Promise<PaginatedLeaderboardCategoryData> =>
    apiFetch<PaginatedLeaderboardCategoryData>(
        `/leaderboard/category${query({ category, page, perPage })}`,
    );

export const fetchTodayLeaderboard = (): Promise<LeaderboardCategoryData> =>
    apiFetch<LeaderboardCategoryData>("/leaderboard/today");

export const fetchProfileStats = (): Promise<ProfileStats> =>
    apiFetch<ProfileStats>("/profile/stats");

export const fetchAuthConfig = (): Promise<{ discord: boolean }> =>
    apiFetch<{ discord: boolean }>("/auth-config");

// ─── Co-op ────────────────────────────────────────────────────────────────────

export const createLobby = (displayName: string): Promise<CoopJoinResponse> =>
    apiFetch<CoopJoinResponse>("/coop", {
        method: "POST",
        body: { displayName },
    });

export const joinLobby = (
    code: string,
    displayName: string,
): Promise<CoopJoinResponse> =>
    apiFetch<CoopJoinResponse>("/coop/join", {
        method: "POST",
        body: { code, displayName },
    });

export const fetchLobby = (code: string): Promise<CoopLobbyState> =>
    apiFetch<CoopLobbyState>(`/coop/${encodeURIComponent(code)}`);

export const startLobby = (
    code: string,
    playerToken: string,
): Promise<{ article: MaskedArticle }> =>
    apiFetch<{ article: MaskedArticle }>(
        `/coop/${encodeURIComponent(code)}/start`,
        { method: "POST", body: { playerToken } },
    );

export const postCoopGuess = (
    code: string,
    playerToken: string,
    word: string,
): Promise<CoopGuessResponse> =>
    apiFetch<CoopGuessResponse>(`/coop/${encodeURIComponent(code)}/guess`, {
        method: "POST",
        body: { playerToken, word },
    });

export const postCoopAction = (
    code: string,
    action: "leave" | "restart" | "abandon",
    playerToken: string,
): Promise<{ success: true }> =>
    apiFetch<{ success: true }>(`/coop/${encodeURIComponent(code)}/${action}`, {
        method: "POST",
        body: { playerToken },
    });

// ─── Daily reminder (Web Push) ────────────────────────────────────────────────

export const fetchPushConfig = (): Promise<PushConfigResponse> =>
    apiFetch<PushConfigResponse>("/push/config");

export const postPushSubscribe = (
    subscription: PushSubscribeRequest,
): Promise<{ success: true }> =>
    apiFetch<{ success: true }>("/push/subscribe", {
        method: "POST",
        body: subscription,
    });

export const postPushEndpoint = (
    action: "unsubscribe" | "played",
    endpoint: string,
): Promise<{ success: true }> =>
    apiFetch<{ success: true }>(`/push/${action}`, {
        method: "POST",
        body: { endpoint },
    });
