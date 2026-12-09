// ─── Masked article ───────────────────────────────────────────────────────────

export interface WordToken {
    type: "word";
    id: string;
    index: number;
    length: number;
}

export interface PunctuationToken {
    type: "punct";
    id: string;
    text: string;
}

export type Token = WordToken | PunctuationToken;

export type ArticlePart = "title" | "content";

export interface MaskedSection {
    titleTokens: Token[];
    contentTokens: Token[];
}

export interface MaskedArticle {
    sections: MaskedSection[];
    totalWords: number;
    /** Game day, `YYYY-MM-DD`. */
    date: string;
    imageCount: number;
}

/** One hidden word slot of the article. Section 0's title is the article title. */
export interface SlotRef {
    section: number;
    part: ArticlePart;
    wordIndex: number;
}

/** A revealed slot: only ever sent for words the player has found. */
export interface WordPosition extends SlotRef {
    display: string;
}

// ─── Guess evaluation ─────────────────────────────────────────────────────────

/**
 * How a guess revealed article words:
 * - `exact`: same word once case and accents are folded
 * - `inflection`: same lemma family (plural, feminine, conjugation: cheval → chevaux)
 * - `typo`: a misspelling of an article word, corrected
 */
export type MatchKind = "exact" | "inflection" | "typo";

/** Article slots whose hidden word is semantically close to the guess. */
export interface NearbyGroup {
    /** Cosine similarity, 0..1. */
    score: number;
    slots: SlotRef[];
}

export interface GuessResult {
    /** The guess, normalized (lowercase, no accents). */
    word: string;
    /** False when the word is neither in the article nor in the dictionary: not counted. */
    known: boolean;
    found: boolean;
    match: MatchKind | null;
    positions: WordPosition[];
    occurrences: number;
    /** Semantic closeness to the closest article word, 0..100; null without a vector. */
    temperature: number | null;
    nearby: NearbyGroup[];
    serverDate: string;
}

// ─── Client / persisted state ─────────────────────────────────────────────────

export interface Player {
    id: number;
    displayName: string;
}

export interface StoredGuess {
    word: string;
    found: boolean;
    match: MatchKind | null;
    occurrences: number;
    temperature: number | null;
    /** posKeys of the slots this guess revealed (absent in caches written before v2.1). */
    slots?: string[];
    player?: Player;
}

/** posKey → display text of a revealed word. */
export type RevealedMap = Record<string, string>;

/** Best semantic hint shown in a still-hidden slot. */
export interface SemanticHint {
    word: string;
    score: number;
}

/** posKey → best semantic hint so far. */
export type HintMap = Record<string, SemanticHint>;

export interface GameCache {
    guesses: StoredGuess[];
    revealed: RevealedMap;
    hints: HintMap;
    saved?: boolean;
    revealedImages?: string[];
}

// ─── API payloads ─────────────────────────────────────────────────────────────

export interface GameStateResponse {
    state: GameCache | null;
}

export interface RevealResponse {
    positions: WordPosition[];
}

export interface HintResponse {
    imageUrl: string;
    hintIndex: number;
    totalImages: number;
}

export interface CompleteGameResponse {
    success: true;
    resultId: number;
    rank: number;
}

export interface YesterdayResponse {
    title: string | null;
}
