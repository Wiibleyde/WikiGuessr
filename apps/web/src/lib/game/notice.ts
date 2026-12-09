export interface GameNotice {
    tone: "info" | "error";
    text: string;
}

function quoted(words: readonly string[]): string {
    return words.map((word) => `« ${word} »`).join(", ");
}

/** "« xxx » : mot inconnu · « yyy » : déjà proposé" for the words a batch skipped. */
export function skippedWordsNotice(
    unknown: string[],
    duplicates: string[],
): GameNotice | null {
    const parts: string[] = [];
    if (unknown.length > 0) {
        parts.push(
            `${quoted(unknown)} : ${unknown.length > 1 ? "mots inconnus" : "mot inconnu"}`,
        );
    }
    if (duplicates.length > 0) {
        parts.push(
            `${quoted(duplicates)} : déjà proposé${duplicates.length > 1 ? "s" : ""}`,
        );
    }
    return parts.length > 0 ? { tone: "info", text: parts.join(" · ") } : null;
}
