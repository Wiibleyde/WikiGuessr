import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GuessResult } from "@wikiguessr/shared/game";
import { decodeEmbeddings, EmbeddingsBuilder } from "#api/game/embeddings";
import {
    buildGameIndex,
    evaluateGuess,
    type GameIndex,
    initEngine,
    verifyWin,
} from "#api/game/engine";
import { stemFrench } from "#api/game/stemmer";
import { osaDistance } from "#api/game/typo";

// Hand-made 8-dimensional "semantic" space: one axis per theme.
const HORSE = 0;
const SING = 1;
const SEA = 2;
const WALL = 3;
const NEGATION = 4;
const MOTHER = 5;
const CAR = 6;
const FILLER = 7;

function vec(...weights: [axis: number, weight: number][]): number[] {
    const v = new Array<number>(8).fill(0);
    for (const [axis, weight] of weights) v[axis] = weight;
    return v;
}

const VOCAB: [string, number[]][] = [
    ["le", vec([FILLER, 1])],
    ["la", vec([FILLER, 1], [HORSE, 0.6])],
    ["ne", vec([NEGATION, 1])],
    ["cheval", vec([HORSE, 1])],
    ["chevaux", vec([HORSE, 0.95], [FILLER, 0.3])],
    ["jument", vec([HORSE, 0.8], [MOTHER, 0.6])],
    ["chanter", vec([SING, 1])],
    ["chantait", vec([SING, 0.9], [FILLER, 0.3])],
    ["mer", vec([SEA, 1])],
    ["mere", vec([MOTHER, 1], [SEA, 0.2])],
    ["mur", vec([WALL, 1])],
    ["voiture", vec([CAR, 1])],
    ["mai", vec([FILLER, 0.5], [CAR, 0.5])],
    ["mais", vec([NEGATION, 1], [FILLER, 0.2])],
    ["perte", vec([WALL, 0.3], [CAR, 0.9])],
    ["porte", vec([WALL, 0.9], [CAR, 0.3])],
    ["conseil", vec([WALL, 1])],
    ["conseils", vec([SING, 1])],
];

let dir: string;
let fixture: string;

/** A dictionary where "developement" is a rare, crawl-only misspelling. */
let withRareMisspelling: string;

beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "wikiguessr-engine-"));
    const builder = new EmbeddingsBuilder(8);
    for (const [word, v] of VOCAB) builder.add(word, v);
    fixture = join(dir, "fixture.bin");
    await Bun.write(fixture, builder.encode());

    const big = new EmbeddingsBuilder(8, 60_000);
    big.add("developpement", vec([CAR, 1]));
    big.add("enveloppement", vec([HORSE, 1]));
    for (let i = 0; big.count < 55_000; i++) {
        big.add(`filler${i}`, vec([FILLER, 1], [i % 7, 0.5]));
    }
    big.add("developement", vec([CAR, 0.95], [FILLER, 0.3]));
    big.add("envelopement", vec([SEA, 1]));
    withRareMisspelling = join(dir, "rare.bin");
    await Bun.write(withRareMisspelling, big.encode());
});

afterAll(async () => {
    // Leave the engine as the other suites expect it: no embeddings.
    const warn = spyOn(console, "warn").mockImplementation(() => {});
    await initEngine(join(dir, "missing.bin"));
    warn.mockRestore();
    await rm(dir, { recursive: true, force: true });
});

function article(title: string, content: string): GameIndex {
    return buildGameIndex({
        title,
        sections: [{ title, content }],
        images: [],
        date: "2026-01-01",
    });
}

function revealed(result: GuessResult): string[] {
    return [...new Set(result.positions.map((p) => p.display))].sort();
}

describe("embeddings file", () => {
    test("round-trips words and cosines through int8", () => {
        const builder = new EmbeddingsBuilder(8, 1);
        builder.add("cheval", vec([HORSE, 1]));
        builder.add("jument", vec([HORSE, 0.8], [MOTHER, 0.6]));
        const decoded = decodeEmbeddings(
            builder.encode().buffer as ArrayBuffer,
        );
        expect(decoded.count).toBe(2);
        expect(decoded.rank("jument")).toBe(1);
        expect(decoded.rank("absent")).toBeUndefined();
        const a = new Float32Array(8);
        const b = new Float32Array(8);
        decoded.unitVector(0, a);
        decoded.unitVector(1, b);
        const dot = a.reduce((sum, x, i) => sum + x * (b[i] ?? 0), 0);
        expect(dot).toBeCloseTo(0.8, 2);
    });

    test("rejects a file that is not an embeddings file", () => {
        expect(() => decodeEmbeddings(new ArrayBuffer(64))).toThrow();
    });
});

describe("stemmer", () => {
    test.each([
        ["cheval", "chevaux"],
        ["chanter", "chantait"],
        ["chanter", "chantée"],
        ["finir", "finissait"],
        ["heureux", "heureuse"],
        ["chanteur", "chanteuses"],
        ["sportif", "sportives"],
        ["premier", "premières"],
        ["différent", "différents"],
        ["château", "châteaux"],
        ["arriver", "arrivée"],
    ])("%s ~ %s", (a, b) => {
        const fold = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "");
        expect(stemFrench(fold(a), a)).toBe(stemFrench(fold(b), b));
    });

    test("passé simple only when the surface form says so", () => {
        expect(stemFrench("fonderent", "fondèrent")).toBe(stemFrench("fonder"));
        expect(stemFrench("different", "différent")).toBe("different");
    });

    test.each([
        ["volcan", "volcanique"],
        ["explosif", "explosions"],
        ["france", "francais"],
        ["important", "importer"],
        ["terre", "terrasse"],
    ])("derivations stay apart: %s / %s", (a, b) => {
        expect(stemFrench(a)).not.toBe(stemFrench(b));
    });
});

describe("osaDistance", () => {
    test("counts an adjacent transposition as one edit", () => {
        expect(osaDistance("chevla", "cheval", 2)).toBe(1);
        expect(osaDistance("mer", "mur", 2)).toBe(1);
        expect(osaDistance("chat", "cheval", 1)).toBe(2);
        expect(osaDistance("abc", "abc", 0)).toBe(0);
    });
});

describe("with embeddings", () => {
    beforeAll(async () => {
        await initEngine(fixture);
    });

    test("exact match folds case and accents", () => {
        const index = article("Mammifère", "Le mammifère est un animal.");
        const result = evaluateGuess(index, "MAMMIFERE");
        expect(result).toMatchObject({
            word: "mammifere",
            known: true,
            found: true,
            match: "exact",
            temperature: 100,
            serverDate: "2026-01-01",
        });
        expect(revealed(result)).toEqual(["Mammifère", "mammifère"]);
        expect(result.occurrences).toBe(2);
    });

    test("an exact guess also reveals its inflections", () => {
        const index = article("Cheval", "Les chevaux galopent.");
        const result = evaluateGuess(index, "cheval");
        expect(result.match).toBe("exact");
        expect(revealed(result)).toEqual(["Cheval", "chevaux"]);
    });

    test.each([
        ["chevaux", "Le cheval galope.", "cheval"],
        ["cheval", "Les chevaux galopent.", "chevaux"],
        ["chanter", "Il chantait fort.", "chantait"],
        ["chantait", "Il aime chanter.", "chanter"],
    ])("inflection: %s reveals %p", (guess, content, word) => {
        const result = evaluateGuess(article("Zzz", content), guess);
        expect(result.match).toBe("inflection");
        expect(revealed(result)).toEqual([word]);
    });

    test.each([
        ["né", "Elle est née à Paris.", ["née"]],
        ["ne", "Elle est née à Paris.", ["née"]],
        ["nées", "Il est né à Paris.", ["né"]],
        ["nee", "Ils sont nés à Paris.", ["nés"]],
    ])("short participle: %s → %p", (guess, content, words) => {
        const result = evaluateGuess(article("Zzz", content), guess);
        expect(result.found).toBe(true);
        expect(revealed(result)).toEqual(words);
    });

    test("homographs with distant vectors stay apart", () => {
        // mer/mère share a stem, mai/mais an -s ending; their vectors disagree.
        const index = article("Zzz", "Sa mère arrive en mai.");
        expect(evaluateGuess(index, "mer").found).toBe(false);
        expect(evaluateGuess(index, "mais").found).toBe(false);
    });

    test("corrects a misspelling that is no dictionary word", () => {
        const index = article("Cheval", "Les chevaux galopent.");
        const result = evaluateGuess(index, "chevla");
        expect(result).toMatchObject({ found: true, match: "typo" });
        expect(revealed(result)).toEqual(["Cheval", "chevaux"]);
    });

    test("a long word's plain plural needs no vector agreement", () => {
        const index = article("Zzz", "Le conseil municipal.");
        expect(evaluateGuess(index, "conseils").match).toBe("inflection");
    });

    test("never corrects a dictionary word or a short word", () => {
        const index = article("Zzz", "Le mur est haut. Une porte.");
        const mer = evaluateGuess(index, "mer");
        expect(mer).toMatchObject({ known: true, found: false, match: null });
        expect(mer.positions).toEqual([]);
        // "perte" is one edit from "porte" but a word of its own.
        expect(evaluateGuess(index, "perte").found).toBe(false);
    });

    test("unknown word: not in the article nor the dictionary", () => {
        const index = article("Cheval", "Le cheval galope.");
        expect(evaluateGuess(index, "blorptz")).toMatchObject({
            word: "blorptz",
            known: false,
            found: false,
            match: null,
            temperature: null,
            nearby: [],
            positions: [],
        });
        expect(evaluateGuess(index, "1789")).toMatchObject({ known: true });
        expect(evaluateGuess(index, "  ").known).toBe(false);
    });

    test("a miss gets a temperature and nearby hints", () => {
        const index = article("Cheval", "Le cheval galope vers la voiture.");
        const result = evaluateGuess(index, "jument");
        expect(result.found).toBe(false);
        expect(result.temperature).toBe(80);
        expect(result.nearby).toEqual([
            {
                score: expect.closeTo(0.8, 2),
                slots: [
                    { section: 0, part: "title", wordIndex: 0 },
                    { section: 0, part: "content", wordIndex: 1 },
                ],
            },
        ]);
    });

    test("an unrelated guess is cold and paints nothing", () => {
        const index = article("Cheval", "Le cheval galope.");
        const result = evaluateGuess(index, "chanter");
        expect(result.temperature).toBe(0);
        expect(result.nearby).toEqual([]);
    });

    test("function words neither give nor receive hints", () => {
        const index = article("Cheval", "Le cheval galope.");
        // "la" leans towards "cheval" but is a function word.
        const result = evaluateGuess(index, "la");
        expect(result.temperature).toBe(51);
        expect(result.nearby).toEqual([]);
        expect(
            evaluateGuess(index, "jument").nearby.flatMap((g) => g.slots),
        ).not.toContainEqual({ section: 0, part: "content", wordIndex: 0 });
    });

    test("a found guess is 100 and hints at the other words", () => {
        const index = article("Cheval", "Le cheval et la jument.");
        const result = evaluateGuess(index, "cheval");
        expect(result.temperature).toBe(100);
        expect(result.nearby).toHaveLength(1);
        expect(result.nearby[0]?.score).toBeCloseTo(0.8, 2);
    });

    test("verifyWin uses the same reveal rules", () => {
        const index = article("Le Cheval", "Les chevaux galopent.");
        expect(verifyWin(index, ["le", "chevaux"])).toBe(true);
        expect(verifyWin(index, ["le", "chevla"])).toBe(true);
        expect(verifyWin(index, ["chevaux"])).toBe(false);
        expect(verifyWin(index, ["le", "jument"])).toBe(false);
    });
});

describe("with a large dictionary", () => {
    beforeAll(async () => {
        await initEngine(withRareMisspelling);
    });

    test("corrects a rare crawl misspelling close in meaning", () => {
        const index = article("Zzz", "Le developpement durable.");
        const result = evaluateGuess(index, "developement");
        expect(result).toMatchObject({ known: true, match: "typo" });
        expect(revealed(result)).toEqual(["developpement"]);
    });

    test("does not correct a rare word with another meaning", () => {
        const index = article("Zzz", "Un enveloppement chaud.");
        expect(evaluateGuess(index, "envelopement").found).toBe(false);
    });
});

describe("without embeddings", () => {
    beforeAll(async () => {
        const warn = spyOn(console, "warn").mockImplementation(() => {});
        await initEngine(join(dir, "missing.bin"));
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    test("every word is known, nothing semantic", () => {
        const index = article("Cheval", "Le cheval galope.");
        expect(evaluateGuess(index, "blorptz")).toMatchObject({
            known: true,
            found: false,
            temperature: null,
            nearby: [],
        });
    });

    test("morphology still works, typos are not corrected", () => {
        const index = article("Cheval", "Les chevaux galopent.");
        expect(evaluateGuess(index, "cheval").found).toBe(true);
        expect(evaluateGuess(index, "chevaux").found).toBe(true);
        expect(evaluateGuess(index, "chevla").found).toBe(false);
        expect(verifyWin(index, ["chevaux"])).toBe(true);
    });
});
