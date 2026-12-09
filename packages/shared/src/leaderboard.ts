import type { PaginationMeta } from "./pagination";

/** Identifiant d'une catégorie de classement — extensible via union */
export type LeaderboardCategoryId =
    | "daily"
    | "win-streak"
    | "best-guess"
    | "most-wins";

/** Métadonnées décrivant une catégorie de classement */
export interface LeaderboardCategoryMeta {
    id: LeaderboardCategoryId;
    label: string;
    description: string;
    icon: string; // emoji
    valueLabel: string; // ex: "jours", "essais", "victoires"
    sortOrder: "asc" | "desc"; // asc = lower is better, desc = higher is better
}

/** Une entrée dans un classement */
export interface LeaderboardEntry {
    rank: number;
    userId: string;
    name: string;
    image: string | null;
    value: number;
    detail?: string; // texte complémentaire (ex: "du 01/02 au 08/02")
}

/** Réponse complète d'une catégorie */
export interface LeaderboardCategoryData {
    meta: LeaderboardCategoryMeta;
    entries: LeaderboardEntry[];
}

/** Réponse de l'API /api/leaderboard */
export interface LeaderboardResponse {
    categories: LeaderboardCategoryData[];
}

/** Alias vers le type partagé — conservé pour compatibilité */
export type LeaderboardPaginationMeta = PaginationMeta;
export type { PaginationMeta } from "./pagination";

/** Réponse paginée d'une catégorie — utilisée par /api/leaderboard/category */
export interface PaginatedLeaderboardCategoryData {
    meta: LeaderboardCategoryMeta;
    entries: LeaderboardEntry[];
    pagination: LeaderboardPaginationMeta;
}

/** Réponse de /api/leaderboard/today : les premiers gagnants du jour (catégorie "daily") */
export type TodayLeaderboardResponse = LeaderboardCategoryData;
