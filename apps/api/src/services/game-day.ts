import { getEnv } from "#api/env";

const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
    let formatter = formatters.get(timeZone);
    if (!formatter) {
        // en-CA formats as YYYY-MM-DD.
        formatter = new Intl.DateTimeFormat("en-CA", {
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        });
        formatters.set(timeZone, formatter);
    }
    return formatter;
}

/** The game day (`YYYY-MM-DD`) at `now` in the game timezone; DST is handled by Intl. */
export function gameDayKey(
    now: Date = new Date(),
    timeZone: string = getEnv().GAME_TIMEZONE,
): string {
    return formatterFor(timeZone).format(now);
}

/** A day key as the UTC-midnight Date that Postgres `DATE` columns read and write. */
export function dayKeyToDate(dayKey: string): Date {
    return new Date(`${dayKey}T00:00:00.000Z`);
}

export function dateToDayKey(date: Date): string {
    return date.toISOString().slice(0, 10);
}

export function shiftDayKey(dayKey: string, days: number): string {
    return dateToDayKey(
        new Date(dayKeyToDate(dayKey).getTime() + days * DAY_MS),
    );
}
