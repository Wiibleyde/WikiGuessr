import { describe, expect, test } from "bun:test";
import { sanitizeCache } from "./cache";

describe("sanitizeCache", () => {
    test("upgrades a v1 cache (similarity fields, no hints) to the current shape", () => {
        const v1 = {
            guesses: [
                { word: "cheval", found: true, occurrences: 2, similarity: 1 },
                {
                    word: "chat",
                    found: false,
                    occurrences: 0,
                    similarity: 0.7,
                    proximityReason: {
                        type: "substitution",
                        description: "1 lettre",
                    },
                },
            ],
            revealed: { "0:title:0": "Cheval", "0:title:1": 3 },
            saved: true,
            revealedImages: ["/api/game/hint/image?index=0"],
        };
        expect(sanitizeCache(v1)).toEqual({
            guesses: [
                {
                    word: "cheval",
                    found: true,
                    match: "exact",
                    occurrences: 2,
                    temperature: null,
                },
                {
                    word: "chat",
                    found: false,
                    match: null,
                    occurrences: 0,
                    temperature: null,
                },
            ],
            revealed: { "0:title:0": "Cheval" },
            hints: {},
            saved: true,
            revealedImages: ["/api/game/hint/image?index=0"],
        });
    });

    test("anything unreadable becomes an empty game", () => {
        expect(sanitizeCache("oops").guesses).toEqual([]);
        expect(sanitizeCache({ guesses: "nope", hints: [1] }).hints).toEqual(
            {},
        );
    });
});
