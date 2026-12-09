export function plural(count: number, singular: string, many: string): string {
    return `${count} ${count === 1 ? singular : many}`;
}

/**
 * "9 décembre 2026" from a `YYYY-MM-DD` game day or an ISO date. Game days are stored as UTC
 * midnight, so they are formatted in UTC: a local zone west of Greenwich would show the eve.
 */
export function formatLongDate(date: string): string {
    const value = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
    return value.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    });
}

export function formatRank(rank: number): string {
    return rank === 1 ? "1er" : `${rank}e`;
}
