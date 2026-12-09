import type {
    HintMap,
    RevealedMap,
    StoredGuess,
} from "@wikiguessr/shared/game";
import { normalizeWord } from "@wikiguessr/shared/normalize";

const PART_ORDER: Record<string, number> = { title: 0, content: 1 };

/** Reading order of posKeys (`section:part:wordIndex`): article title first, then each section. */
function compareKeys(a: string, b: string): number {
    const [sa = "0", pa = "", ia = "0"] = a.split(":");
    const [sb = "0", pb = "", ib = "0"] = b.split(":");
    return (
        Number(sa) - Number(sb) ||
        (PART_ORDER[pa] ?? 2) - (PART_ORDER[pb] ?? 2) ||
        Number(ia) - Number(ib)
    );
}

function push(map: Map<string, string[]>, word: string, key: string): void {
    const keys = map.get(word);
    if (keys) keys.push(key);
    else map.set(word, [key]);
}

/**
 * The article slots each guess points at, in reading order: the words a found guess revealed,
 * or the hidden slots where a missed guess is still the displayed semantic hint.
 */
export function guessSlots(
    guesses: readonly StoredGuess[],
    revealed: RevealedMap,
    hints: HintMap,
): Map<string, string[]> {
    const hintKeys = new Map<string, string[]>();
    for (const [key, hint] of Object.entries(hints)) {
        if (revealed[key] === undefined) push(hintKeys, hint.word, key);
    }
    // Caches written before guesses kept their slots: same word once accents are folded.
    let byDisplay: Map<string, string[]> | null = null;

    const slots = new Map<string, string[]>();
    for (const guess of guesses) {
        let keys: string[];
        if (!guess.found) {
            keys = hintKeys.get(guess.word) ?? [];
        } else if (guess.slots && guess.slots.length > 0) {
            keys = guess.slots.filter((key) => revealed[key] !== undefined);
        } else {
            if (byDisplay === null) {
                byDisplay = new Map();
                for (const [key, display] of Object.entries(revealed)) {
                    push(byDisplay, normalizeWord(display), key);
                }
            }
            keys = byDisplay.get(guess.word) ?? [];
        }
        slots.set(guess.word, [...keys].sort(compareKeys));
    }
    return slots;
}
