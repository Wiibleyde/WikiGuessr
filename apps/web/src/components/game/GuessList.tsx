import type { MatchKind, StoredGuess } from "@wikiguessr/shared/game";
import { type CSSProperties, type ReactNode, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { temperatureLevel } from "@/lib/game/temperature";

export type GuessSort = "recent" | "temperature";

const MATCH_TAGS: Record<
    Exclude<MatchKind, "exact">,
    { label: string; title: string }
> = {
    inflection: {
        label: "flexion",
        title: "Une autre forme du mot (pluriel, féminin, conjugaison…) a été trouvée",
    },
    typo: {
        label: "corrigé",
        title: "Faute de frappe corrigée vers un mot de l'article",
    },
};

/** Misses by temperature first (the useful ones when hunting), then unrated misses, then hits. */
function temperatureRank(guess: StoredGuess): number {
    if (guess.found) return -2;
    return guess.temperature ?? -1;
}

function Temperature({ value }: { value: number | null }): ReactNode {
    if (value === null) {
        return (
            <span
                className="text-muted text-xs"
                title="Pas de mesure de proximité pour ce mot"
            >
                —
            </span>
        );
    }
    const level = temperatureLevel(value);
    const rounded = Math.round(value);
    return (
        <span
            className="flex items-center gap-1.5 text-xs"
            title={`Proximité : ${rounded} / 100 (${level.label})`}
        >
            <span
                aria-hidden="true"
                className="hidden h-1.5 w-10 overflow-hidden rounded-full bg-subtle sm:block"
            >
                <span
                    className="block h-full rounded-full"
                    style={{
                        width: `${Math.max(4, rounded)}%`,
                        backgroundColor: `hsl(${level.hue} 80% 50%)`,
                    }}
                />
            </span>
            <span
                className="w-8 text-right font-semibold tabular-nums text-[hsl(var(--temp-h)_80%_31%)] dark:text-[hsl(var(--temp-h)_85%_68%)]"
                style={{ "--temp-h": level.hue } as CSSProperties}
            >
                {rounded}°
            </span>
            <span aria-hidden="true" className="w-5 text-center">
                {level.emoji}
            </span>
        </span>
    );
}

function highlightLabel(guess: StoredGuess, slotCount: number): string {
    const where = `${slotCount} endroit${slotCount > 1 ? "s" : ""}`;
    return guess.found
        ? `Surligner « ${guess.word} » dans l'article (${where})`
        : `Surligner les mots proches de « ${guess.word} » (${where})`;
}

function GuessRow({
    guess,
    latest,
    slotCount,
    selected,
    onSelect,
}: {
    guess: StoredGuess;
    latest: boolean;
    slotCount: number;
    selected: boolean;
    onSelect: (word: string) => void;
}): ReactNode {
    const tag =
        guess.found && guess.match && guess.match !== "exact"
            ? MATCH_TAGS[guess.match]
            : null;
    const rowClass = cn(
        "flex min-h-9 w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm",
        guess.found ? "bg-success-light/50" : "bg-surface",
        latest && "shadow-[inset_3px_0_0_var(--color-primary)]",
        selected && "bg-primary-light ring-2 ring-primary ring-inset",
    );
    const content = (
        <>
            <span className="flex min-w-0 items-center gap-1.5">
                {guess.player && (
                    <span className="max-w-24 shrink-0 truncate text-muted text-xs">
                        {guess.player.displayName}
                    </span>
                )}
                <span
                    className={cn(
                        "truncate font-medium",
                        guess.found ? "text-success-text" : "text-text",
                    )}
                >
                    {guess.word}
                </span>
                {tag && (
                    <span
                        title={tag.title}
                        className="shrink-0 rounded border border-success/30 px-1 text-[0.65rem] text-success-text uppercase tracking-wide"
                    >
                        {tag.label}
                    </span>
                )}
            </span>
            {guess.found ? (
                <span
                    className="shrink-0 font-semibold text-success-text text-xs tabular-nums"
                    title={`${guess.occurrences} occurrence${guess.occurrences > 1 ? "s" : ""} dans l'article`}
                >
                    ×{guess.occurrences}
                </span>
            ) : (
                <Temperature value={guess.temperature} />
            )}
        </>
    );
    if (slotCount === 0) {
        return (
            <li>
                <div className={rowClass}>{content}</div>
            </li>
        );
    }
    return (
        <li>
            <button
                type="button"
                aria-pressed={selected}
                title={highlightLabel(guess, slotCount)}
                onClick={() => onSelect(guess.word)}
                className={cn(
                    rowClass,
                    "cursor-pointer transition-colors hover:bg-primary-light/40 focus-visible:outline-2 focus-visible:outline-ring focus-visible:-outline-offset-2",
                )}
            >
                {content}
            </button>
        </li>
    );
}

interface GuessListProps {
    /** Newest first. */
    guesses: StoredGuess[];
    latestWords: ReadonlySet<string>;
    /** Article slots each guess points at, by word. */
    slotsByWord: ReadonlyMap<string, readonly string[]>;
    selectedWord: string | null;
    onSelect: (word: string) => void;
    className?: string;
}

export function GuessList({
    guesses,
    latestWords,
    slotsByWord,
    selectedWord,
    onSelect,
    className,
}: GuessListProps): ReactNode {
    const [sort, setSort] = useState<GuessSort>("recent");
    const sorted = useMemo(
        () =>
            sort === "recent"
                ? guesses
                : [...guesses].sort(
                      (a, b) => temperatureRank(b) - temperatureRank(a),
                  ),
        [guesses, sort],
    );

    return (
        <aside
            aria-label="Essais"
            // Sticky on the aside itself: it is the flex item, so it can travel the whole height
            // of the row; the inner card would be pinned inside an aside exactly its own size.
            className={cn(
                "w-full shrink-0 lg:sticky lg:top-[calc(var(--navbar-h)+var(--game-header-h,0px)+1rem)] lg:w-80",
                className,
            )}
        >
            <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                <div className="flex items-center justify-between gap-2 border-border border-b bg-page px-3 py-2">
                    <h2 className="font-semibold text-sm text-text-secondary">
                        Essais ({guesses.length})
                    </h2>
                    <fieldset className="flex rounded-lg border border-border bg-surface p-0.5 text-xs">
                        <legend className="sr-only">Trier les essais</legend>
                        {(
                            [
                                ["recent", "Récents"],
                                ["temperature", "Température"],
                            ] as const
                        ).map(([value, label]) => (
                            <label
                                key={value}
                                className={cn(
                                    "cursor-pointer rounded-md px-2 py-1 font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
                                    sort === value
                                        ? "bg-primary-light text-primary-text"
                                        : "text-muted hover:text-text",
                                )}
                            >
                                <input
                                    type="radio"
                                    name="guess-sort"
                                    value={value}
                                    checked={sort === value}
                                    onChange={() => setSort(value)}
                                    className="sr-only"
                                />
                                {label}
                            </label>
                        ))}
                    </fieldset>
                </div>
                {guesses.length === 0 ? (
                    <p className="p-4 text-center text-muted text-xs">
                        Aucun essai pour l'instant. Proposez un mot !
                    </p>
                ) : (
                    <ol className="max-h-48 divide-y divide-subtle overflow-y-auto overscroll-contain lg:max-h-[calc(100dvh-var(--navbar-h)-var(--game-header-h,0px)-6rem)]">
                        {sorted.map((guess) => (
                            <GuessRow
                                key={guess.word}
                                guess={guess}
                                latest={latestWords.has(guess.word)}
                                slotCount={
                                    slotsByWord.get(guess.word)?.length ?? 0
                                }
                                selected={selectedWord === guess.word}
                                onSelect={onSelect}
                            />
                        ))}
                    </ol>
                )}
                {guesses.length > 0 && (
                    <p className="border-border border-t bg-page px-3 py-1.5 text-[0.7rem] text-muted">
                        Cliquez sur un essai pour le repérer dans l'article.
                    </p>
                )}
            </div>
        </aside>
    );
}
