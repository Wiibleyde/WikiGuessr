import { describe, expect, test } from "bun:test";
import type { StoredGuess } from "@wikiguessr/shared/game";
import { guessSlots } from "./highlight";

function guess(word: string, found: boolean, slots?: string[]): StoredGuess {
    return {
        word,
        found,
        match: found ? "exact" : null,
        occurrences: slots?.length ?? 0,
        temperature: found ? 100 : 50,
        ...(slots ? { slots } : {}),
    };
}

describe("guessSlots", () => {
    const revealed = {
        "1:content:4": "chevaux",
        "0:title:0": "Cheval",
        "1:content:9": "Élève",
        "1:title:2": "élève",
    };

    test("found guesses point at their own slots, in reading order", () => {
        const slots = guessSlots(
            [guess("cheval", true, ["1:content:4", "0:title:0"])],
            revealed,
            {},
        );
        expect(slots.get("cheval")).toEqual(["0:title:0", "1:content:4"]);
    });

    test("older caches without slots match revealed words by folded spelling", () => {
        const slots = guessSlots([guess("eleve", true)], revealed, {});
        expect(slots.get("eleve")).toEqual(["1:title:2", "1:content:9"]);
    });

    test("misses point at the hidden slots where they are still the hint", () => {
        const slots = guessSlots(
            [guess("reine", false), guess("prince", false)],
            revealed,
            {
                "1:content:12": { word: "reine", score: 0.6 },
                "1:content:3": { word: "reine", score: 0.5 },
                "1:content:4": { word: "reine", score: 0.7 },
            },
        );
        // 1:content:4 is revealed now: its stale hint no longer counts.
        expect(slots.get("reine")).toEqual(["1:content:3", "1:content:12"]);
        expect(slots.get("prince")).toEqual([]);
    });
});
