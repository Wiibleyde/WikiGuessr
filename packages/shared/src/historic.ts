import type { PaginationMeta } from "./pagination";

export interface PageEntry {
    id: number;
    title: string;
    /** ISO date of the game day. */
    date: string;
    url: string;
    resolvedCount: number;
}

export interface PaginatedHistoricResponse {
    entries: PageEntry[];
    pagination: PaginationMeta;
}

export interface HistoricDatesResponse {
    /** `YYYY-MM-DD` game days that have a page, today excluded. */
    dates: string[];
}
