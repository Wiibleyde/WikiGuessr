import type {
    HintMap,
    MaskedArticle,
    NearbyGroup,
    RevealedMap,
    WordPosition,
    WordToken,
} from "./game";

export function posKey(
    section: number,
    part: string,
    wordIndex: number,
): string {
    return `${section}:${part}:${wordIndex}`;
}

export function applyPositions(
    prev: RevealedMap,
    positions: readonly WordPosition[],
): RevealedMap {
    if (positions.length === 0) return prev;
    const next = { ...prev };
    for (const pos of positions) {
        next[posKey(pos.section, pos.part, pos.wordIndex)] = pos.display;
    }
    return next;
}

/**
 * Keeps, for every still-hidden slot, the closest guess so far. Slots already
 * revealed lose their hint.
 */
export function applyNearby(
    prev: HintMap,
    word: string,
    nearby: readonly NearbyGroup[],
    revealed: RevealedMap,
): HintMap {
    let next: HintMap | null = null;
    for (const group of nearby) {
        for (const slot of group.slots) {
            const key = posKey(slot.section, slot.part, slot.wordIndex);
            if (revealed[key] !== undefined) continue;
            const current = (next ?? prev)[key];
            if (current && current.score >= group.score) continue;
            next ??= { ...prev };
            next[key] = { word, score: group.score };
        }
    }
    for (const key of Object.keys(next ?? prev)) {
        if (revealed[key] === undefined) continue;
        next ??= { ...prev };
        delete next[key];
    }
    return next ?? prev;
}

export function computeRevealPercentage(
    revealed: RevealedMap,
    article: MaskedArticle | null,
): number {
    const totalWords = article?.totalWords ?? 0;
    return totalWords > 0
        ? Math.round((Object.keys(revealed).length / totalWords) * 100)
        : 0;
}

export function checkWinCondition(
    article: MaskedArticle,
    revealed: RevealedMap,
): boolean {
    const titleWords = article.sections[0]?.titleTokens.filter(
        (t): t is WordToken => t.type === "word",
    );
    return (
        titleWords !== undefined &&
        titleWords.length > 0 &&
        titleWords.every(
            (t) => revealed[posKey(0, "title", t.index)] !== undefined,
        )
    );
}
