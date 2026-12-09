import { describe, expect, test } from "bun:test";
import type { HintMap, NearbyGroup } from "./game";
import { applyNearby, posKey } from "./positions";

const slot = (wordIndex: number) => ({
    section: 1,
    part: "content" as const,
    wordIndex,
});

describe("applyNearby", () => {
    test("keeps the closest guess per hidden slot", () => {
        const first: NearbyGroup[] = [
            { score: 0.5, slots: [slot(1), slot(2)] },
        ];
        const second: NearbyGroup[] = [{ score: 0.7, slots: [slot(2)] }];

        const afterFirst = applyNearby({}, "roi", first, {});
        const afterSecond = applyNearby(afterFirst, "reine", second, {});
        const afterWeaker = applyNearby(
            afterSecond,
            "prince",
            [{ score: 0.6, slots: [slot(2)] }],
            {},
        );

        expect(afterWeaker).toEqual({
            [posKey(1, "content", 1)]: { word: "roi", score: 0.5 },
            [posKey(1, "content", 2)]: { word: "reine", score: 0.7 },
        });
    });

    test("never hints a revealed slot and drops hints of newly revealed ones", () => {
        const hints: HintMap = {
            [posKey(1, "content", 1)]: { word: "roi", score: 0.5 },
        };
        const revealed = {
            [posKey(1, "content", 1)]: "Reine",
            [posKey(1, "content", 3)]: "trône",
        };

        const next = applyNearby(
            hints,
            "couronne",
            [{ score: 0.6, slots: [slot(3), slot(4)] }],
            revealed,
        );

        expect(next).toEqual({
            [posKey(1, "content", 4)]: { word: "couronne", score: 0.6 },
        });
    });

    test("returns the same object when nothing changes", () => {
        const hints: HintMap = {
            [posKey(1, "content", 1)]: { word: "roi", score: 0.9 },
        };
        expect(
            applyNearby(hints, "x", [{ score: 0.4, slots: [slot(1)] }], {}),
        ).toBe(hints);
    });
});
