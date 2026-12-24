import { describe, expect, test } from "bun:test";
import type { StoredGuess } from "@wikiguessr/shared/game";
import { guessTimeline, shareText } from "./share";

function miss(temperature: number | null, word = "secret"): StoredGuess {
    return { word, found: false, match: null, occurrences: 0, temperature };
}

function hit(word = "secret"): StoredGuess {
    return {
        word,
        found: true,
        match: "exact",
        occurrences: 1,
        temperature: null,
    };
}

describe("guessTimeline", () => {
    test("reads from the first guess to the winning one", () => {
        expect(
            guessTimeline([hit(), hit(), miss(75), miss(null), miss(5)]),
        ).toBe("🧊⬛🥵🟩🏆");
    });

    test("a first-guess win is only the trophy", () => {
        expect(guessTimeline([hit()])).toBe("🏆");
    });

    test("condenses a long game to ten emojis, keeping the hottest miss of each step", () => {
        const oldestFirst = Array.from({ length: 90 }, (_, i) =>
            miss(i % 10 === 0 ? 95 : 5),
        );
        expect(guessTimeline([hit(), ...oldestFirst.reverse()])).toBe(
            `${"🔥".repeat(9)}🏆`,
        );
    });
});

describe("shareText", () => {
    const base = {
        date: "2026-12-24",
        guesses: [hit("behaine"), miss(5, "voiture")],
        hintsUsed: 0,
        streak: null,
        url: "https://example.test",
    };

    test("leaves out hints and streak when there is nothing to say", () => {
        const expected = [
            "WikiGuessr - 24 décembre 2026",
            "Trouvé en 2 essais",
            "🧊🏆",
            "https://example.test",
        ].join("\n");
        expect(shareText(base)).toBe(expected);
        expect(shareText({ ...base, streak: 1 })).toBe(expected);
    });

    test("includes hints and streak, never a guessed word", () => {
        const text = shareText({ ...base, hintsUsed: 1, streak: 5 });
        expect(text).toContain(
            "Trouvé en 2 essais, 1 indice\n5 jours d'affilée",
        );
        expect(text).not.toContain("behaine");
        expect(text).not.toContain("voiture");
    });
});
