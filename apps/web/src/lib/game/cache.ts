import { STORAGE_KEY_PREFIX } from "@wikiguessr/shared/constants";
import type {
    GameCache,
    HintMap,
    MatchKind,
    RevealedMap,
    StoredGuess,
} from "@wikiguessr/shared/game";

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export const EMPTY_CACHE: GameCache = {
    guesses: [],
    revealed: {},
    hints: {},
    revealedImages: [],
};

function cacheKey(date: string): string {
    return `${STORAGE_KEY_PREFIX}${date}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toMatch(value: unknown): MatchKind | null {
    return value === "exact" || value === "inflection" || value === "typo"
        ? value
        : null;
}

function toGuess(value: unknown): StoredGuess | null {
    if (!isRecord(value) || typeof value.word !== "string") return null;
    const found = value.found === true;
    return {
        word: value.word,
        found,
        match: found ? (toMatch(value.match) ?? "exact") : null,
        occurrences:
            typeof value.occurrences === "number" ? value.occurrences : 0,
        temperature:
            typeof value.temperature === "number" ? value.temperature : null,
        ...(Array.isArray(value.slots) &&
        value.slots.every((slot) => typeof slot === "string")
            ? { slots: value.slots as string[] }
            : {}),
        ...(isRecord(value.player) &&
        typeof value.player.id === "number" &&
        typeof value.player.displayName === "string"
            ? {
                  player: {
                      id: value.player.id,
                      displayName: value.player.displayName,
                  },
              }
            : {}),
    };
}

function toStringMap(value: unknown): RevealedMap {
    if (!isRecord(value)) return {};
    const out: RevealedMap = {};
    for (const [key, text] of Object.entries(value)) {
        if (typeof text === "string") out[key] = text;
    }
    return out;
}

function toHints(value: unknown): HintMap {
    if (!isRecord(value)) return {};
    const out: HintMap = {};
    for (const [key, hint] of Object.entries(value)) {
        if (
            isRecord(hint) &&
            typeof hint.word === "string" &&
            typeof hint.score === "number"
        ) {
            out[key] = { word: hint.word, score: hint.score };
        }
    }
    return out;
}

/**
 * Accepts any stored shape (v1 caches carry `similarity` and no `hints`; the server copy may
 * be from an older client) and returns a well-formed {@link GameCache}.
 */
export function sanitizeCache(value: unknown): GameCache {
    if (!isRecord(value)) return EMPTY_CACHE;
    const guesses = Array.isArray(value.guesses)
        ? value.guesses
              .map(toGuess)
              .filter((guess): guess is StoredGuess => guess !== null)
        : [];
    const revealedImages = Array.isArray(value.revealedImages)
        ? value.revealedImages.filter(
              (url): url is string => typeof url === "string",
          )
        : [];
    return {
        guesses,
        revealed: toStringMap(value.revealed),
        hints: toHints(value.hints),
        saved: value.saved === true,
        revealedImages,
    };
}

export function loadCache(date: string): GameCache | null {
    try {
        const raw = localStorage.getItem(cacheKey(date));
        return raw === null ? null : sanitizeCache(JSON.parse(raw));
    } catch {
        return null;
    }
}

export function saveCache(date: string, cache: GameCache): void {
    try {
        localStorage.setItem(cacheKey(date), JSON.stringify(cache));
    } catch {
        // Storage full or disabled: the game keeps working for this visit.
    }
}

/** Drops the caches of other game days (never the theme or other app keys). */
export function clearOldCaches(currentDate: string): void {
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (!key?.startsWith(STORAGE_KEY_PREFIX)) continue;
            const day = key.slice(STORAGE_KEY_PREFIX.length);
            if (DAY_KEY.test(day) && day !== currentDate) {
                localStorage.removeItem(key);
            }
        }
    } catch {
        // Storage disabled: nothing to clean.
    }
}
