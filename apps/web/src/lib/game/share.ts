import type { StoredGuess } from "@wikiguessr/shared/game";
import { formatLongDate, plural } from "@/lib/format";
import { temperatureLevel } from "./temperature";

const TIMELINE_STEPS = 9;

function stepEmoji(guesses: StoredGuess[]): string {
    const misses = guesses.filter((guess) => !guess.found);
    if (misses.length * 2 <= guesses.length) return "🟩";
    const temperatures = misses.flatMap((guess) => guess.temperature ?? []);
    if (temperatures.length === 0) return "⬛";
    return temperatureLevel(Math.max(...temperatures)).emoji;
}

/** The game from first to last guess, long games condensed, ending on the winning guess. */
export function guessTimeline(newestFirst: readonly StoredGuess[]): string {
    const guesses = newestFirst.slice(1).reverse();
    const steps = Math.min(TIMELINE_STEPS, guesses.length);
    const emojis = Array.from({ length: steps }, (_, i) =>
        stepEmoji(
            guesses.slice(
                Math.floor((i * guesses.length) / steps),
                Math.floor(((i + 1) * guesses.length) / steps),
            ),
        ),
    );
    return `${emojis.join("")}🏆`;
}

export interface ShareInput {
    date: string;
    /** Newest first, as stored. */
    guesses: readonly StoredGuess[];
    hintsUsed: number;
    streak: number | null;
    url: string;
}

/** Never contains a guessed word: the text is read by people who have not played yet. */
export function shareText({
    date,
    guesses,
    hintsUsed,
    streak,
    url,
}: ShareInput): string {
    const score = [plural(guesses.length, "essai", "essais")];
    if (hintsUsed > 0) score.push(plural(hintsUsed, "indice", "indices"));
    const lines = [
        `WikiGuessr - ${formatLongDate(date)}`,
        `Trouvé en ${score.join(", ")}`,
    ];
    if (streak !== null && streak > 1) {
        lines.push(`${streak} jours d'affilée`);
    }
    lines.push(guessTimeline(guesses), url);
    return lines.join("\n");
}
