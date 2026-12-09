import { TOKEN_REGEX } from "@wikiguessr/shared/constants";
import type {
    ArticlePart,
    MaskedArticle,
    MaskedSection,
    Token,
    WordPosition,
} from "@wikiguessr/shared/game";
import { normalizeWord } from "@wikiguessr/shared/normalize";
import type { WikiSection } from "@wikiguessr/shared/wiki";

export interface ArticleWord {
    normalized: string;
    display: string;
    index: number;
}

export interface TokenizeResult {
    tokens: Token[];
    words: ArticleWord[];
}

export function tokenize(text: string, prefix = ""): TokenizeResult {
    const tokens: Token[] = [];
    const words: ArticleWord[] = [];
    let wordIndex = 0;
    let tokenId = 0;
    const regex = new RegExp(TOKEN_REGEX.source, TOKEN_REGEX.flags);

    for (
        let match = regex.exec(text);
        match !== null;
        match = regex.exec(text)
    ) {
        const word = match[1];
        if (word) {
            tokens.push({
                type: "word",
                id: `${prefix}w${tokenId++}`,
                index: wordIndex,
                length: word.length,
            });
            words.push({
                normalized: normalizeWord(word),
                display: word,
                index: wordIndex,
            });
            wordIndex++;
        } else {
            tokens.push({
                type: "punct",
                id: `${prefix}p${tokenId++}`,
                text: match[0],
            });
        }
    }

    return { tokens, words };
}

export interface ArticleInput {
    title: string;
    sections: WikiSection[];
    images: string[];
    /** Game day, `YYYY-MM-DD`. */
    date: string;
}

/** The article as the game engine sees it: masked tokens plus every word's slots. */
export interface Article {
    maskedArticle: MaskedArticle;
    /** normalized word → every slot it occupies, with its display form */
    wordGroups: Map<string, WordPosition[]>;
    titleWords: ArticleWord[];
    images: string[];
    date: string;
}

function addSlots(
    groups: Map<string, WordPosition[]>,
    words: ArticleWord[],
    section: number,
    part: ArticlePart,
): void {
    for (const w of words) {
        const position: WordPosition = {
            section,
            part,
            wordIndex: w.index,
            display: w.display,
        };
        const existing = groups.get(w.normalized);
        if (existing) existing.push(position);
        else groups.set(w.normalized, [position]);
    }
}

/** Section 0's title is the article title; the other sections keep their own title. */
export function buildArticle(input: ArticleInput): Article {
    const wordGroups = new Map<string, WordPosition[]>();
    const title = tokenize(input.title, "s0t-");
    let totalWords = 0;

    const sections: MaskedSection[] = input.sections.map((section, i) => {
        const heading = i === 0 ? title : tokenize(section.title, `s${i}t-`);
        const content = tokenize(section.content, `s${i}c-`);
        addSlots(wordGroups, heading.words, i, "title");
        addSlots(wordGroups, content.words, i, "content");
        totalWords += heading.words.length + content.words.length;
        return { titleTokens: heading.tokens, contentTokens: content.tokens };
    });

    return {
        maskedArticle: {
            sections,
            totalWords,
            date: input.date,
            imageCount: input.images.length,
        },
        wordGroups,
        titleWords: title.words,
        images: input.images,
        date: input.date,
    };
}

export function allPositions(article: Article): WordPosition[] {
    const all: WordPosition[] = [];
    for (const positions of article.wordGroups.values()) all.push(...positions);
    return all;
}
