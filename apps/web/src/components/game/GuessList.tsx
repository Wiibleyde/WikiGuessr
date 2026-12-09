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

function GuessRow({
    guess,
    latest,
}: {
    guess: StoredGuess;
    latest: boolean;
}): ReactNode {
    const tag =
        guess.found && guess.match && guess.match !== "exact"
            ? MATCH_TAGS[guess.match]
            : null;
    return (
        <li
            className={cn(
                "flex min-h-9 items-center justify-between gap-2 px-3 py-1.5 text-sm",
                guess.found ? "bg-success-light/50" : "bg-surface",
                latest && "shadow-[inset_3px_0_0_var(--color-primary)]",
            )}
        >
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
        </li>
    );
}

interface GuessListProps {
    /** Newest first. */
    guesses: StoredGuess[];
    latestWords: ReadonlySet<string>;
    className?: string;
}

export function GuessList({
    guesses,
    latestWords,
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
            className={cn("w-full shrink-0 lg:w-80", className)}
        >
            <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm lg:sticky lg:top-[calc(var(--navbar-h)+var(--game-header-h,0px)+1rem)]">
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
                            />
                        ))}
                    </ol>
                )}
            </div>
        </aside>
    );
}
