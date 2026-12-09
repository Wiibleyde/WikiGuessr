// French inflection stemmer: the Snowball French algorithm
// (snowballstem.org/algorithms/french) cut down to inflections and adapted to
// the game's accent-free normalized words ("chantée" → "chantee").
//
// The game reveals inflections (plural, feminine, conjugation), not derived
// words: Snowball's step 1 (-ique, -isme, -ation, -ité, -ment, …) would make
// "volcanique" reveal "volcan" and "explosif" reveal "explosions", so it is
// replaced by gender/number rules only: -eaux → -eau, -aux → -al,
// -if(s) → -iv (sportif ↔ sportive), -eux/-eur(s) → -eus (heureux ↔ heureuse,
// chanteur ↔ chanteuse). The residual "-ion" and verbal "-ions" rules go too
// (they merge "explosion" with "exploser"), and so do the verb endings that
// mostly hit nouns: -ant(e)(s) (important → importer, restaurant), -ais
// (français → France, japonais → Japon), -as (Nicolas → Nicole) and the
// imperfect subjunctive -asse… (terrasse → terre). Verb steps 2a/2b otherwise,
// the residual s/e/ier/ière step and the un-doubling are Snowball's.
//
// Implemented in-repo rather than pulled from npm: the published ports expect
// accented input (their é, ée, èrent, ière suffixes never match folded text)
// and run the derivational step. Accent adaptations:
//   - suffixes are listed folded (ée → ee, ière → iere); bare "é"/"és" fold to
//     "e"/"es", which the residual step removes the same way;
//   - "èrent" (passé simple) folds to "erent", which would also cut
//     "différent" → "diff" but not "différents": it is stripped only when the
//     caller's accented surface form ends with "èrent";
//   - the rare circumflex forms (âmes, ât, îmes, îtes) are dropped: folded, they
//     would cut "avocat", "limites", ….
// Stems are only compared with each other, never shown. Over-merges left
// (parti ↔ partir, port ↔ porte) are for the engine's vector check.

const VOWELS = "aeiouy";

function isVowel(c: string | undefined): boolean {
    return c !== undefined && c.length === 1 && VOWELS.includes(c);
}

/** Suffix → replacement or group, looked up longest first. */
function table(groups: Record<string, string[]>): Map<string, string> {
    const map = new Map<string, string>();
    for (const [group, suffixes] of Object.entries(groups)) {
        for (const suffix of suffixes) map.set(suffix, group);
    }
    return map;
}

/** Gender/number endings → replacement (all but "eaux" need R1). */
const GENDER_NUMBER = table({
    eau: ["eaux"],
    al: ["aux"],
    iv: ["if", "ifs"],
    eus: ["eux", "eur", "eurs"],
});

const I_VERB = table({
    i: [
        "i",
        "ie",
        "ies",
        "ir",
        "ira",
        "irai",
        "iraIent",
        "irais",
        "irait",
        "iras",
        "irent",
        "irez",
        "iriez",
        "irions",
        "irons",
        "iront",
        "is",
        "issaIent",
        "issais",
        "issait",
        "issant",
        "issante",
        "issantes",
        "issants",
        "isse",
        "issent",
        "isses",
        "issez",
        "issiez",
        "issions",
        "issons",
        "it",
    ],
});

const VERB = table({
    delete: [
        "ee",
        "ees",
        "er",
        "era",
        "erai",
        "eraIent",
        "erais",
        "erait",
        "eras",
        "erez",
        "eriez",
        "erions",
        "erons",
        "eront",
        "ez",
        "iez",
    ],
    a: ["a", "ai", "aIent", "ait"],
});

const RESIDUAL = table({
    i: ["ier", "iere", "Ier", "Iere"],
    e: ["e"],
});

const ENDING_UNDOUBLE = ["enn", "onn", "ett", "ell", "eill"];

interface Match {
    suffix: string;
    group: string;
    /** Index where the suffix starts. */
    at: number;
}

function longest(
    word: string,
    suffixes: Map<string, string>,
    minStart = 0,
): Match | null {
    for (let len = Math.min(word.length - minStart, 8); len > 0; len--) {
        const suffix = word.slice(word.length - len);
        const group = suffixes.get(suffix);
        if (group) return { suffix, group, at: word.length - len };
    }
    return null;
}

/** Marks u/i between vowels, y next to a vowel and u after q as consonants. */
function prelude(word: string): string {
    const chars = [...word];
    for (let i = 0; i < chars.length; i++) {
        const c = chars[i];
        const prev = chars[i - 1];
        const next = chars[i + 1];
        if ((c === "u" || c === "i") && isVowel(prev) && isVowel(next)) {
            chars[i] = c.toUpperCase();
        } else if (c === "y" && (isVowel(prev) || isVowel(next))) {
            chars[i] = "Y";
        } else if (c === "u" && prev === "q") {
            chars[i] = "U";
        }
    }
    return chars.join("");
}

/** R1: just past the first non-vowel that follows a vowel. */
function r1Start(word: string): number {
    for (let i = 0; i < word.length - 1; i++) {
        if (isVowel(word[i]) && !isVowel(word[i + 1])) return i + 2;
    }
    return word.length;
}

function rvStart(word: string): number {
    if (word.length >= 3 && isVowel(word[0]) && isVowel(word[1])) return 3;
    if (/^(par|col|tap)/.test(word)) return 3;
    for (let i = 1; i < word.length; i++) {
        if (isVowel(word[i])) return i + 1;
    }
    return word.length;
}

class Stemmer {
    readonly pV: number;
    readonly p1: number;

    constructor(public w: string) {
        this.pV = rvStart(w);
        this.p1 = r1Start(w);
    }

    /** Replaces the last `length` letters with `by`. */
    replace(length: number, by = ""): void {
        this.w = this.w.slice(0, this.w.length - length) + by;
    }

    genderNumber(): boolean {
        const m = longest(this.w, GENDER_NUMBER);
        if (!m || (m.group !== "eau" && m.at < this.p1)) return false;
        this.replace(m.suffix.length, m.group);
        return true;
    }

    /** Step 2a: -ir verb endings, after a consonant, inside RV. */
    iVerbSuffix(): boolean {
        const m = longest(this.w, I_VERB, this.pV);
        if (!m) return false;
        const before = this.w[m.at - 1];
        if (m.at - 1 < this.pV || isVowel(before)) return false;
        this.replace(m.suffix.length);
        return true;
    }

    /** Step 2b: other verb endings, inside RV. */
    verbSuffix(passeSimple: boolean): boolean {
        if (passeSimple && this.w.length - 5 >= this.pV) {
            this.replace(5);
            return true;
        }
        const m = longest(this.w, VERB, this.pV);
        if (!m) return false;
        this.replace(m.suffix.length);
        if (
            m.group === "a" &&
            this.w.endsWith("e") &&
            this.w.length - 1 >= this.pV
        ) {
            this.replace(1);
        }
        return true;
    }

    residualSuffix(): void {
        if (this.w.endsWith("s") && !"aious".includes(this.w.at(-2) ?? "a")) {
            this.replace(1);
        }
        const m = longest(this.w, RESIDUAL, this.pV);
        if (m) this.replace(m.suffix.length, m.group === "i" ? "i" : "");
    }
}

/**
 * Inflection stem of a normalized (lowercase, accent-free) French word.
 * `surface`, the accented lowercase form when known, only unlocks "-èrent".
 */
export function stemFrench(word: string, surface?: string): string {
    if (word.length <= 2) return word;
    const s = new Stemmer(prelude(word));
    if (
        s.genderNumber() ||
        s.iVerbSuffix() ||
        s.verbSuffix(surface?.endsWith("èrent") === true)
    ) {
        if (s.w.endsWith("Y")) s.replace(1, "i");
    } else {
        s.residualSuffix();
    }
    if (ENDING_UNDOUBLE.some((e) => s.w.endsWith(e))) s.replace(1);
    return s.w.toLowerCase();
}
