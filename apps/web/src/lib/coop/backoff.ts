export const RECONNECT_BASE_MS = 500;
export const RECONNECT_MAX_MS = 15_000;

// Jittered so every player of a lobby that lost the server together does not reconnect in lockstep.
export function reconnectDelayMs(
    attempt: number,
    random: () => number = Math.random,
): number {
    const ceiling = Math.min(
        RECONNECT_MAX_MS,
        RECONNECT_BASE_MS * 2 ** Math.max(0, attempt),
    );
    return Math.round(ceiling / 2 + (random() * ceiling) / 2);
}
