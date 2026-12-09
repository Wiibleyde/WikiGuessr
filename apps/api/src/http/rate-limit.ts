import { HttpError } from "#api/http/errors";

export interface RateLimitOptions {
    capacity: number;
    refillPerSecond: number;
}

interface Bucket {
    tokens: number;
    updatedAtMs: number;
}

const SWEEP_ABOVE = 10_000;

/** A token bucket per key: `capacity` requests at once, then `refillPerSecond`. */
export class RateLimiter {
    private readonly buckets = new Map<string, Bucket>();

    constructor(private readonly options: RateLimitOptions) {}

    /** Takes a token; returns 0 when allowed, else the milliseconds until the next one. */
    take(key: string, nowMs: number = Date.now()): number {
        const { capacity, refillPerSecond } = this.options;
        const bucket = this.buckets.get(key);
        const refilled = bucket
            ? Math.min(
                  capacity,
                  bucket.tokens +
                      ((nowMs - bucket.updatedAtMs) / 1000) * refillPerSecond,
              )
            : capacity;
        const allowed = refilled >= 1;
        this.buckets.set(key, {
            tokens: allowed ? refilled - 1 : refilled,
            updatedAtMs: nowMs,
        });
        if (this.buckets.size > SWEEP_ABOVE) this.sweep(nowMs);
        return allowed
            ? 0
            : Math.ceil(((1 - refilled) / refillPerSecond) * 1000);
    }

    reset(): void {
        this.buckets.clear();
    }

    private sweep(nowMs: number): void {
        const fullAfterMs =
            (this.options.capacity / this.options.refillPerSecond) * 1000;
        for (const [key, bucket] of this.buckets) {
            if (nowMs - bucket.updatedAtMs > fullAfterMs)
                this.buckets.delete(key);
        }
    }
}

// A guess is one keystroke burst away from the next: a fast typist sends a few per second, a
// script hundreds. Solo and co-op share nothing, so a co-op party never starves the daily game.
export const guessRateLimiter = new RateLimiter({
    capacity: 30,
    refillPerSecond: 1,
});
export const coopGuessRateLimiter = new RateLimiter({
    capacity: 30,
    refillPerSecond: 1,
});

export interface AddressSource {
    requestIP(request: Request): { address: string } | null;
}

// Caddy replaces X-Forwarded-For with the peer it sees, as it trusts no upstream proxy: the
// right-most entry is the client. Without a proxy (dev), the socket address is.
export function clientAddress(
    request: Request,
    server: AddressSource | null,
): string {
    const forwarded = request.headers.get("x-forwarded-for");
    const last = forwarded?.split(",").at(-1)?.trim();
    if (last) return last;
    return server?.requestIP(request)?.address ?? "unknown";
}

export const RATE_LIMITED_MESSAGE =
    "Trop de requêtes, réessayez dans quelques secondes";

export function enforceRateLimit(limiter: RateLimiter, key: string): void {
    const retryAfterMs = limiter.take(key);
    if (retryAfterMs === 0) return;
    throw new HttpError(429, RATE_LIMITED_MESSAGE, {
        "retry-after": String(Math.max(1, Math.ceil(retryAfterMs / 1000))),
    });
}
