import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { formatLongDate, formatRank, plural } from "@/lib/format";
import type { GameNotice } from "@/lib/game/notice";
import { GameInput } from "./GameInput";

interface GameHeaderProps {
    date: string;
    percentage: number;
    guessCount: number;
    hintsUsed: number;
    won: boolean;
    abandoned?: boolean;
    coop?: boolean;
    yesterday?: string | null;
    todayRank?: number | null;
    streak?: number | null;
    /** Shown under the victory message. */
    winAction?: ReactNode;
    guessing: boolean;
    notice: GameNotice | null;
    onSubmit: (input: string) => void;
}

export function GameHeader({
    date,
    percentage,
    guessCount,
    hintsUsed,
    won,
    abandoned = false,
    coop = false,
    yesterday,
    todayRank,
    streak,
    winAction,
    guessing,
    notice,
    onSubmit,
}: GameHeaderProps): ReactNode {
    const facts = [
        coop ? null : formatLongDate(date),
        plural(guessCount, "essai", "essais"),
        coop ? null : plural(hintsUsed, "indice", "indices"),
        `${percentage} % révélé`,
    ].filter((fact): fact is string => fact !== null);

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted text-xs sm:text-sm">
                {coop && <Badge color="success">Co-op</Badge>}
                {facts.map((fact, i) => (
                    <span key={fact} className="whitespace-nowrap">
                        {i > 0 && (
                            <span aria-hidden="true" className="mr-2">
                                ·
                            </span>
                        )}
                        {fact}
                    </span>
                ))}
                {yesterday && (
                    <span className="basis-full truncate sm:basis-auto">
                        <span
                            aria-hidden="true"
                            className="mr-2 hidden sm:inline"
                        >
                            ·
                        </span>
                        Hier :{" "}
                        <span className="font-medium text-text">
                            {yesterday}
                        </span>
                    </span>
                )}
            </div>

            <ProgressBar percentage={percentage} />

            {abandoned ? (
                <div
                    className="rounded-xl border border-danger/30 bg-danger-light/60 p-3 text-center"
                    aria-live="polite"
                >
                    <p className="font-bold font-heading text-danger-text text-lg">
                        Partie abandonnée — réponse révélée
                    </p>
                </div>
            ) : won ? (
                <div
                    className="rounded-xl border border-success/30 bg-success-light p-3 text-center"
                    aria-live="polite"
                >
                    <p className="font-bold font-heading text-lg text-success-text">
                        Bravo ! Trouvé en{" "}
                        {plural(guessCount, "essai", "essais")}
                        {hintsUsed > 0 &&
                            ` avec ${plural(hintsUsed, "indice", "indices")}`}{" "}
                        !
                    </p>
                    {todayRank != null && (
                        <p className="mt-1 text-sm text-success-text/80">
                            Vous êtes {formatRank(todayRank)} aujourd'hui 🏆
                        </p>
                    )}
                    {streak != null && streak > 1 && (
                        <p className="mt-1 text-sm text-success-text/80">
                            {streak} jours d'affilée
                        </p>
                    )}
                    {winAction}
                </div>
            ) : (
                <GameInput
                    onSubmit={onSubmit}
                    guessing={guessing}
                    notice={notice}
                />
            )}
        </div>
    );
}
