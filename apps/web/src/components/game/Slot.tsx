import type { SemanticHint } from "@wikiguessr/shared/game";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { hintIntensity } from "@/lib/game/temperature";

interface SlotProps {
    length: number;
    text: string | undefined;
    hint: SemanticHint | undefined;
    isLastFound: boolean;
}

/**
 * One article word: revealed text, or a masked box sized to the word that shows the closest
 * semantic guess so far in grey. The box is as wide as the longer of the word and the hint, so
 * a longer hint never overflows onto its neighbours.
 */
export function Slot({
    length,
    text,
    hint,
    isLastFound,
}: SlotProps): ReactNode {
    if (text !== undefined) {
        return (
            <span
                className={cn(
                    "inline-block rounded bg-success-light px-0.5 text-success-text leading-snug",
                    isLastFound &&
                        "animate-reveal ring-2 ring-warning ring-offset-1 ring-offset-surface",
                )}
            >
                {text}
            </span>
        );
    }

    const width = Math.max(length, hint ? hint.word.length : 0);
    const intensity = hint ? hintIntensity(hint.score) : 0;
    return (
        <span className="mx-px inline-flex flex-col items-center align-middle">
            <span
                className="flex h-[1.15em] items-center justify-center rounded bg-subtle"
                style={{ minWidth: `${width}ch` }}
                title={
                    hint
                        ? `Proche de « ${hint.word} » (${Math.round(hint.score * 100)} %)`
                        : undefined
                }
            >
                {hint && (
                    <span
                        aria-hidden="true"
                        className="select-none whitespace-nowrap px-0.5 text-[0.85em] text-text-secondary italic leading-none"
                        style={{ opacity: 0.45 + intensity * 0.55 }}
                    >
                        {hint.word}
                    </span>
                )}
            </span>
            <span
                aria-hidden="true"
                className="mt-px select-none text-[0.55em] text-muted leading-none"
            >
                {length}
            </span>
        </span>
    );
}
