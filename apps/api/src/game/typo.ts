/**
 * Optimal string alignment distance (Damerau-Levenshtein where each substring
 * is edited at most once: insertions, deletions, substitutions and adjacent
 * transpositions). Gives up early: any result above `max` is returned as
 * `max + 1`.
 */
export function osaDistance(a: string, b: string, max: number): number {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const n = b.length;
    let prevPrev = new Uint16Array(n + 1);
    let prev = new Uint16Array(n + 1);
    let row = new Uint16Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;

    for (let i = 1; i <= a.length; i++) {
        row[0] = i;
        let rowMin = i;
        const ca = a.charCodeAt(i - 1);
        for (let j = 1; j <= n; j++) {
            const cb = b.charCodeAt(j - 1);
            let d = Math.min(
                (prev[j] ?? 0) + 1,
                (row[j - 1] ?? 0) + 1,
                (prev[j - 1] ?? 0) + (ca === cb ? 0 : 1),
            );
            if (
                i > 1 &&
                j > 1 &&
                ca === b.charCodeAt(j - 2) &&
                a.charCodeAt(i - 2) === cb
            ) {
                d = Math.min(d, (prevPrev[j - 2] ?? 0) + 1);
            }
            row[j] = d;
            if (d < rowMin) rowMin = d;
        }
        if (rowMin > max) return max + 1;
        [prevPrev, prev, row] = [prev, row, prevPrev];
    }
    return Math.min(prev[n] ?? 0, max + 1);
}
