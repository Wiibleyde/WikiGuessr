import { MAX_GUESS_LENGTH } from "@wikiguessr/shared/constants";

const WORD_REGEX = /[\p{L}0-9]+/gu;

/**
 * The words of a guess input, split like the article itself is tokenized: "l'homme" is the
 * two article words "l" and "homme", so it is guessed as both.
 */
export function splitGuessInput(input: string): string[] {
    return (input.slice(0, MAX_GUESS_LENGTH).match(WORD_REGEX) ?? []).filter(
        (word) => word.length > 0,
    );
}
