// The guess engine: the one place that decides what a guess reveals.
//
// Contract used by the services (solo and co-op):
//   initEngine(embeddingsPath)       once at boot, before serving (loads the word vectors)
//   buildGameIndex(input)            once per article (daily page, co-op lobby)
//   evaluateGuess(index, raw)        one guess → GuessResult (shared DTO)
//   verifyWin(index, guessedWords)   every title word revealed by some guess
//   allPositions(index.article)      the full reveal, after a verified win
//
// A guess reveals, in order of precedence for `match`:
//   exact       the same normalized word (case, accents and ligatures folded);
//   inflection  article words of the same family: same inflection stem
//               (stemmer.ts) or the plural/feminine endings e/s/es/x ("petit" ↔
//               "petite"), kept only when the two vectors agree, so that "mer" ↛
//               "mère", "mai" ↛ "mais", "port" ↛ "porte"; plain -s/-x plurals of
//               words over 4 letters need no agreement; the agreement forms of a
//               short "-é" participle (né ↔ née/nés/nées) need none either, the
//               vectors cannot vouch for them ("ne" is mostly the negation);
//   typo        when nothing above matched: the closest article word by OSA
//               distance (1 for 5–8 letters, 2 from 9), only if the guess is no
//               dictionary word, or a rare one very close in meaning (a
//               misspelling common enough to be in the crawl: "developement").
//               Never for ≤ 4 letters: "mer" ↛ "mur".
// A word in neither the article nor the dictionary (nor a number) is unknown.
// Every known guess with a vector gets a temperature (closest article word)
// and the article slots its vector is close to (Pédantix grey hints).
//
// Thresholds, from scripts/tune-engine.ts runs on French Wikipedia articles
// with the fastText cc.fr vectors (int8, cosines below):
//   - inflections: cheval/chevaux .70, chanter/chantait .63, petit/petite .51,
//     premier/premières .39, grand/grandes .34. Collisions on the same stem or
//     ending: mer/mère .23, mai/mais .22, port/porte .33, cour/cours .33,
//     fil/fils .41, point/pointe .32, marche (marché)/marcher .31. Short words
//     collide most, hence 0.42 up to 4 letters and 0.33 above.
//   - typos: crawl misspellings sit at .55–.76 from their correct form
//     (developement .76, cheveaux .75, apparament .66, habitans .56) and rank
//     past 50k; real neighbours rank higher or sit lower (viles/villes .50 at
//     101k, connection/connexion .35 at 9k).
//   - hints: related words sit at .45–.80 (jument→Cheval .65, reine→roi .63,
//     cacao→vanille .63), noise starts below ~.45 (courir→lever .45,
//     mur→derrière .49 is the worst kept). Misses typically score 40–75: an
//     unrelated word still finds some article word around .40.
//
// Without an embeddings file the engine still works: every word is known, no
// temperature, no hints, inflections are not cross-checked, and typos are not
// corrected (with no dictionary, "porte" would be "corrected" to "perte").

import type {
    GuessResult,
    MatchKind,
    NearbyGroup,
    SlotRef,
    WordPosition,
} from "@wikiguessr/shared/game";
import { normalizeWord } from "@wikiguessr/shared/normalize";
import { type Article, type ArticleInput, buildArticle } from "./article";
import { type Embeddings, loadEmbeddings } from "./embeddings";
import { stemFrench } from "./stemmer";
import { STOPWORDS } from "./stopwords";
import { osaDistance } from "./typo";

export type { Article, ArticleInput } from "./article";
export { allPositions } from "./article";

const INFLECTION_MIN_COS = 0.33;
/** Short words collide more ("mer"/"mère", "port"/"porte"): stricter check. */
const INFLECTION_MIN_COS_SHORT = 0.42;
const SHORT_WORD_LENGTH = 4;
/** Stems shorter than this only match through the e/s/es/x endings. */
const MIN_STEM_LENGTH = 3;
const INFLECTION_ENDINGS = ["e", "s", "es", "x"];
const PARTICIPLE_REGEX = /^(.+)(é|ée|és|ées)$/;
const PARTICIPLE_ENDINGS = ["e", "ee", "es", "ees"];
/** Longer participles are stems like any other word ("chantée" → "chant"). */
const MAX_PARTICIPLE_BASE = 2;

const TYPO_MIN_COS = 0.55;
const TYPO_MIN_RANK = 50_000;

const NEARBY_MIN_COS = 0.45;
const MAX_NEARBY_GROUPS = 12;
/** Article words this short get no hint slot (l, d, qu, …). */
const MIN_NEARBY_LENGTH = 3;

const NUMBER_REGEX = /^[0-9]+$/;

let embeddings: Embeddings | null = null;

interface Entry {
    word: string;
    positions: WordPosition[];
    stem: string;
    /** Row in `GameIndex.vectors`, or -1 without a vector. */
    row: number;
}

export interface GameIndex {
    article: Article;
    /** The dictionary this index was built with (null: no semantics). */
    embeddings: Embeddings | null;
    entries: Map<string, Entry>;
    byStem: Map<string, Entry[]>;
    byParticiple: Map<string, Entry[]>;
    /** Unit vectors of the entries that have one, `dim` floats per row. */
    vectors: Float32Array;
    dim: number;
    /** Entries whose vector is a hint target. */
    semantic: Entry[];
}

export async function initEngine(embeddingsPath: string): Promise<void> {
    if (!(await Bun.file(embeddingsPath).exists())) {
        embeddings = null;
        console.warn(
            `[engine] no embeddings at ${embeddingsPath}: running without semantics (bun run --filter @wikiguessr/api embeddings)`,
        );
        return;
    }
    const started = performance.now();
    embeddings = await loadEmbeddings(embeddingsPath);
    console.log(
        `[engine] ${embeddings.count} word vectors loaded in ${Math.round(performance.now() - started)} ms`,
    );
}

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
}

export function buildGameIndex(input: ArticleInput): GameIndex {
    const article = buildArticle(input);
    const entries = new Map<string, Entry>();
    const byStem = new Map<string, Entry[]>();
    const byParticiple = new Map<string, Entry[]>();
    const ranks: number[] = [];
    const semantic: Entry[] = [];

    for (const [word, positions] of article.wordGroups) {
        let participle: string | null = null;
        let surface = word;
        for (const { display } of positions) {
            const lower = display.toLowerCase();
            const m = PARTICIPLE_REGEX.exec(lower);
            if (m?.[1] && m[1].length <= MAX_PARTICIPLE_BASE) {
                participle = normalizeWord(m[1]);
            }
            if (lower.endsWith("èrent")) surface = lower;
        }
        const rank = embeddings?.rank(word);
        const entry: Entry = {
            word,
            positions,
            stem: stemFrench(word, surface),
            row: rank === undefined ? -1 : ranks.push(rank) - 1,
        };
        if (
            entry.row >= 0 &&
            word.length >= MIN_NEARBY_LENGTH &&
            !STOPWORDS.has(word)
        ) {
            semantic.push(entry);
        }
        entries.set(word, entry);
        if (entry.stem.length >= MIN_STEM_LENGTH) {
            pushTo(byStem, entry.stem, entry);
        }
        if (participle) pushTo(byParticiple, participle, entry);
    }

    const dim = embeddings?.dim ?? 0;
    const vectors = new Float32Array(ranks.length * dim);
    if (embeddings) {
        for (let row = 0; row < ranks.length; row++) {
            embeddings.unitVector(
                ranks[row] ?? 0,
                vectors.subarray(row * dim, (row + 1) * dim),
            );
        }
    }
    return {
        article,
        embeddings,
        entries,
        byStem,
        byParticiple,
        vectors,
        dim,
        semantic,
    };
}

/** The guess as the engine sees it. */
interface Probe {
    word: string;
    /** Lowercased raw input, accents kept. */
    surface: string;
    rank: number | undefined;
    /** Unit vector, when the word is in the dictionary. */
    vector: Float32Array | null;
}

function probe(index: GameIndex, raw: string): Probe {
    const { embeddings } = index;
    const surface = raw.trim().toLowerCase();
    const word = normalizeWord(surface);
    const rank = word ? embeddings?.rank(word) : undefined;
    let vector: Float32Array | null = null;
    if (embeddings && rank !== undefined) {
        vector = new Float32Array(embeddings.dim);
        embeddings.unitVector(rank, vector);
    }
    return { word, surface, rank, vector };
}

function cosine(index: GameIndex, vector: Float32Array, row: number): number {
    const { vectors, dim } = index;
    const offset = row * dim;
    let dot = 0;
    for (let i = 0; i < dim; i++)
        dot += (vector[i] ?? 0) * (vectors[offset + i] ?? 0);
    return dot;
}

/** Vectors agree, or one is missing (rare names, numbers: trust morphology). */
function sameFamily(
    index: GameIndex,
    word: string,
    vector: Float32Array | null,
    entry: Entry,
): boolean {
    if (vector === null || entry.row < 0) return true;
    const short = Math.min(word.length, entry.word.length) <= SHORT_WORD_LENGTH;
    return (
        cosine(index, vector, entry.row) >=
        (short ? INFLECTION_MIN_COS_SHORT : INFLECTION_MIN_COS)
    );
}

interface Reveal {
    match: MatchKind;
    entries: Set<Entry>;
}

/** Exact word plus its inflection family in the article. */
function revealFamily(
    index: GameIndex,
    word: string,
    surface: string,
    vector: Float32Array | null,
): Set<Entry> {
    const found = new Set<Entry>();
    const exact = index.entries.get(word);
    if (exact) found.add(exact);

    const stem = stemFrench(word, surface);
    if (stem.length >= MIN_STEM_LENGTH) {
        for (const entry of index.byStem.get(stem) ?? []) {
            if (!found.has(entry) && sameFamily(index, word, vector, entry)) {
                found.add(entry);
            }
        }
    }

    for (const ending of INFLECTION_ENDINGS) {
        const variants = [word + ending];
        if (word.endsWith(ending) && word.length - ending.length >= 2) {
            variants.push(word.slice(0, -ending.length));
        }
        for (const variant of variants) {
            const entry = index.entries.get(variant);
            if (!entry || found.has(entry)) continue;
            // A plain plural of a long word is never a homograph, while its
            // vector may drift ("conseil"/"conseils" .31): no check needed.
            const plural =
                (ending === "s" || ending === "x") &&
                Math.min(word.length, variant.length) > SHORT_WORD_LENGTH;
            if (plural || sameFamily(index, word, vector, entry)) {
                found.add(entry);
            }
        }
    }

    // Short "-é" participles (né ↔ née/nés/nées): the vectors cannot vouch for
    // them ("ne" is the negation), the accented article display or guess does.
    const typed = PARTICIPLE_REGEX.exec(surface)?.[1];
    if (typed && typed.length <= MAX_PARTICIPLE_BASE) {
        const base = normalizeWord(typed);
        for (const ending of PARTICIPLE_ENDINGS) {
            const entry = index.entries.get(base + ending);
            if (entry) found.add(entry);
        }
    }
    for (const ending of PARTICIPLE_ENDINGS) {
        if (!word.endsWith(ending) || word.length <= ending.length) continue;
        const base = word.slice(0, -ending.length);
        for (const entry of index.byParticiple.get(base) ?? [])
            found.add(entry);
    }
    return found;
}

function maxTypoDistance(length: number): number {
    if (length >= 9) return 2;
    return length >= 5 ? 1 : 0;
}

function correctTypo(index: GameIndex, guess: Probe): Entry | null {
    if (!index.embeddings) return null;
    const max = maxTypoDistance(guess.word.length);
    if (max === 0) return null;
    const inDictionary = guess.rank !== undefined;
    if (inDictionary && (guess.rank ?? 0) < TYPO_MIN_RANK) return null;

    let best: Entry | null = null;
    let bestDistance = max + 1;
    for (const entry of index.entries.values()) {
        if (entry.word.length < 5) continue;
        const distance = osaDistance(guess.word, entry.word, max);
        if (distance > max) continue;
        if (
            inDictionary &&
            (entry.row < 0 ||
                guess.vector === null ||
                cosine(index, guess.vector, entry.row) < TYPO_MIN_COS)
        ) {
            continue;
        }
        if (
            distance < bestDistance ||
            (distance === bestDistance &&
                entry.positions.length > (best?.positions.length ?? 0))
        ) {
            best = entry;
            bestDistance = distance;
        }
    }
    return best;
}

function resolve(index: GameIndex, guess: Probe): Reveal | null {
    if (!guess.word) return null;
    const family = revealFamily(index, guess.word, guess.surface, guess.vector);
    if (family.size > 0) {
        return {
            match: index.entries.has(guess.word) ? "exact" : "inflection",
            entries: family,
        };
    }
    const target = correctTypo(index, guess);
    if (!target) return null;
    let vector: Float32Array | null = null;
    if (target.row >= 0) {
        vector = index.vectors.subarray(
            target.row * index.dim,
            (target.row + 1) * index.dim,
        );
    }
    return {
        match: "typo",
        entries: revealFamily(index, target.word, target.word, vector),
    };
}

function semantics(
    index: GameIndex,
    guess: Probe,
    revealed: ReadonlySet<Entry>,
): { best: number | null; nearby: NearbyGroup[] } | null {
    if (!guess.vector || index.semantic.length === 0) return null;
    const hints = !STOPWORDS.has(guess.word);
    let best: number | null = null;
    const close: { score: number; entry: Entry }[] = [];
    for (const entry of index.semantic) {
        if (revealed.has(entry)) continue;
        const score = cosine(index, guess.vector, entry.row);
        if (best === null || score > best) best = score;
        if (hints && score >= NEARBY_MIN_COS) close.push({ score, entry });
    }
    close.sort((a, b) => b.score - a.score);
    const nearby = close
        .slice(0, MAX_NEARBY_GROUPS)
        .map(({ score, entry }) => ({
            score: Math.round(score * 1000) / 1000,
            slots: entry.positions.map(
                ({ section, part, wordIndex }): SlotRef => ({
                    section,
                    part,
                    wordIndex,
                }),
            ),
        }));
    return { best, nearby };
}

export function evaluateGuess(index: GameIndex, raw: string): GuessResult {
    const guess = probe(index, raw);
    const reveal = resolve(index, guess);
    const positions: WordPosition[] = [];
    for (const entry of reveal?.entries ?? [])
        positions.push(...entry.positions);
    const found = positions.length > 0;
    const known =
        found ||
        (guess.word.length > 0 &&
            (index.embeddings === null ||
                guess.rank !== undefined ||
                NUMBER_REGEX.test(guess.word)));
    const sem = known
        ? semantics(index, guess, reveal?.entries ?? new Set())
        : null;

    let temperature: number | null = null;
    if (found) temperature = 100;
    else if (sem?.best != null) {
        temperature = Math.min(99, Math.max(0, Math.round(sem.best * 100)));
    }
    return {
        word: guess.word,
        known,
        found,
        match: found ? (reveal?.match ?? null) : null,
        positions,
        occurrences: positions.length,
        temperature,
        nearby: sem?.nearby ?? [],
        serverDate: index.article.date,
    };
}

export function verifyWin(index: GameIndex, guessedWords: string[]): boolean {
    const revealed = new Set<Entry>();
    for (const raw of guessedWords) {
        for (const entry of resolve(index, probe(index, raw))?.entries ?? []) {
            revealed.add(entry);
        }
    }
    const titleWords = index.article.titleWords;
    return (
        titleWords.length > 0 &&
        titleWords.every((w) => {
            const entry = index.entries.get(w.normalized);
            return entry !== undefined && revealed.has(entry);
        })
    );
}
