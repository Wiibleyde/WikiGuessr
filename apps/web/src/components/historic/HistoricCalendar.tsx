import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { cn } from "@/lib/cn";

const DAYS = [
    ["Lun", "lundi"],
    ["Mar", "mardi"],
    ["Mer", "mercredi"],
    ["Jeu", "jeudi"],
    ["Ven", "vendredi"],
    ["Sam", "samedi"],
    ["Dim", "dimanche"],
] as const;
const MONTHS = [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
];

interface HistoricCalendarProps {
    /** `YYYY-MM-DD` days that have a page. */
    availableDates: string[];
    selectedDate: string | null;
    onSelect: (date: string | null) => void;
}

function dayKey(year: number, month: number, day: number): string {
    return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The month first shown: the selection's, else the latest playable day's (SSR-stable). */
function initialMonth(
    selected: string | null,
    available: string[],
): [number, number] {
    const reference =
        selected ??
        available.reduce<string | null>(
            (latest, date) =>
                latest === null || date > latest ? date : latest,
            null,
        );
    if (reference) {
        return [
            Number(reference.slice(0, 4)),
            Number(reference.slice(5, 7)) - 1,
        ];
    }
    const now = new Date();
    return [now.getFullYear(), now.getMonth()];
}

export function HistoricCalendar({
    availableDates,
    selectedDate,
    onSelect,
}: HistoricCalendarProps): ReactNode {
    const [[year, month], setView] = useState(() =>
        initialMonth(selectedDate, availableDates),
    );
    // Only known after hydration: the server's clock and zone are not the visitor's.
    const [today, setToday] = useState<string | null>(null);
    useEffect(() => {
        const now = new Date();
        setToday(dayKey(now.getFullYear(), now.getMonth(), now.getDate()));
    }, []);

    const available = new Set(availableDates);
    const firstDow = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const isCurrentMonth =
        today?.startsWith(dayKey(year, month, 1).slice(0, 7)) === true;

    const shift = (delta: number): void =>
        setView(([y, m]) => {
            const next = m + delta;
            return [y + Math.floor(next / 12), ((next % 12) + 12) % 12];
        });

    return (
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
                <button
                    type="button"
                    onClick={() => shift(-1)}
                    className="flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-page hover:text-text"
                    aria-label="Mois précédent"
                >
                    <ChevronLeft aria-hidden="true" className="size-4" />
                </button>
                <h2
                    className="font-semibold text-sm text-text capitalize"
                    aria-live="polite"
                >
                    {MONTHS[month]} {year}
                </h2>
                <button
                    type="button"
                    onClick={() => shift(1)}
                    disabled={isCurrentMonth}
                    className="flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-page hover:text-text disabled:pointer-events-none disabled:opacity-30"
                    aria-label="Mois suivant"
                >
                    <ChevronRight aria-hidden="true" className="size-4" />
                </button>
            </div>

            <fieldset className="grid grid-cols-7 gap-y-1">
                <legend className="sr-only">Jours du mois</legend>
                {DAYS.map(([short, long]) => (
                    <abbr
                        key={short}
                        title={long}
                        className="py-1 text-center text-muted text-xs no-underline"
                    >
                        {short}
                    </abbr>
                ))}
                {Array.from({ length: firstDow }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: padding cells are positional
                    <span key={`pad-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => {
                    const day = i + 1;
                    const key = dayKey(year, month, day);
                    const isAvailable = available.has(key);
                    const isSelected = selectedDate === key;
                    return (
                        <button
                            key={key}
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => onSelect(isSelected ? null : key)}
                            aria-pressed={isSelected}
                            aria-label={`${day} ${MONTHS[month]} ${year}${isAvailable ? "" : " (aucune page)"}`}
                            className={cn(
                                "mx-auto flex size-8 items-center justify-center rounded-md text-xs transition-colors",
                                isSelected &&
                                    "bg-primary font-semibold text-white",
                                !isSelected &&
                                    isAvailable &&
                                    "bg-success-light font-medium text-success-text hover:bg-success/30",
                                !isAvailable &&
                                    "cursor-not-allowed text-muted/50",
                                key === today &&
                                    !isSelected &&
                                    "ring-1 ring-primary",
                            )}
                        >
                            {day}
                        </button>
                    );
                })}
            </fieldset>

            {selectedDate && (
                <button
                    type="button"
                    onClick={() => onSelect(null)}
                    className="mt-3 w-full rounded-lg py-1.5 text-center text-muted text-xs transition-colors hover:bg-page hover:text-text"
                >
                    Effacer la sélection
                </button>
            )}
        </div>
    );
}
