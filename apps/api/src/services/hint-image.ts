import sharp from "sharp";
import { log } from "#api/http/logger";
import { WIKI_USER_AGENT } from "#api/services/wiki";

export const OBFUSCATION_PROFILE = "hard-v3";

const MAX_WIDTH = 600;
const WEBP_QUALITY = 75;
const PIXELATION_DIVISOR = 14;
const MIN_PIXELATED_SIZE = 24;
const OBFUSCATION_BLUR = 3;

// Wikimedia throttles image downloads hard: one at a time, spaced, and a 429 is retried after
// the delay it asks for.
const MAX_FETCH_RETRIES = 4;
const MIN_TIME_BETWEEN_FETCHES_MS = 1200;
const BASE_RETRY_DELAY_MS = 1500;
const FETCH_TIMEOUT_MS = 15_000;

let cache: { dayKey: string; entries: Map<number, Uint8Array> } | null = null;
const inFlight = new Map<string, Promise<Uint8Array | null>>();

let queue: Promise<unknown> = Promise.resolve();
let nextFetchAt = 0;

/** Runs `task` once every earlier one has settled: one upstream download at a time. */
function serialized<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
}

function retryDelayMs(response: Response, attempt: number): number {
    const retryAfter = response.headers.get("retry-after");
    if (retryAfter) {
        const seconds = Number.parseInt(retryAfter, 10);
        if (!Number.isNaN(seconds)) {
            return Math.max(seconds * 1000, BASE_RETRY_DELAY_MS);
        }
        const date = Date.parse(retryAfter);
        if (!Number.isNaN(date)) {
            return Math.max(date - Date.now(), BASE_RETRY_DELAY_MS);
        }
    }
    return BASE_RETRY_DELAY_MS * attempt;
}

async function download(imageUrl: string): Promise<ArrayBuffer | null> {
    for (let attempt = 1; attempt <= MAX_FETCH_RETRIES; attempt++) {
        const waitMs = nextFetchAt - Date.now();
        if (waitMs > 0) await Bun.sleep(waitMs);
        nextFetchAt = Date.now() + MIN_TIME_BETWEEN_FETCHES_MS;
        const response = await fetch(imageUrl, {
            headers: { "user-agent": WIKI_USER_AGENT },
            signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (response.ok) return response.arrayBuffer();
        if (response.status !== 429 || attempt === MAX_FETCH_RETRIES) {
            log("warn", "hint image download failed", {
                status: response.status,
            });
            return null;
        }
        await Bun.sleep(retryDelayMs(response, attempt));
    }
    return null;
}

/** Pixelated, blurred and noised: the shapes and colours remain, the details do not. */
export async function obfuscate(input: ArrayBuffer): Promise<Uint8Array> {
    const resized = await sharp(input)
        .resize({ width: MAX_WIDTH, withoutEnlargement: true })
        .toBuffer({ resolveWithObject: true });
    const { width, height } = resized.info;

    const pixelated = await sharp(resized.data)
        .resize({
            width: Math.max(
                MIN_PIXELATED_SIZE,
                Math.round(width / PIXELATION_DIVISOR),
            ),
            height: Math.max(
                MIN_PIXELATED_SIZE,
                Math.round(height / PIXELATION_DIVISOR),
            ),
            fit: "fill",
            kernel: "nearest",
        })
        .toBuffer();

    const noise = Buffer.alloc(width * height * 4);
    for (let i = 0; i < noise.length; i++) {
        noise[i] = i % 4 === 3 ? 120 : Math.floor(Math.random() * 256);
    }

    const output = await sharp(pixelated)
        .resize({ width, height, fit: "fill", kernel: "nearest" })
        .blur(OBFUSCATION_BLUR)
        .composite([
            {
                input: noise,
                raw: { width, height, channels: 4 },
                blend: "overlay",
            },
        ])
        .webp({ quality: WEBP_QUALITY })
        .toBuffer();
    return new Uint8Array(output);
}

async function downloadAndObfuscate(
    imageUrl: string,
): Promise<Uint8Array | null> {
    const input = await serialized(() => download(imageUrl));
    return input ? obfuscate(input) : null;
}

/**
 * The obfuscated hint `index` of the day, cached in memory for the day. Concurrent requests for
 * the same image share one download. Null when Wikimedia would not serve it.
 */
export async function getHintImage(
    dayKey: string,
    index: number,
    imageUrl: string,
): Promise<Uint8Array | null> {
    if (cache?.dayKey !== dayKey) cache = { dayKey, entries: new Map() };
    const entries = cache.entries;
    const cached = entries.get(index);
    if (cached) return cached;

    const key = `${dayKey}:${index}`;
    let promise = inFlight.get(key);
    if (!promise) {
        promise = downloadAndObfuscate(imageUrl).finally(() =>
            inFlight.delete(key),
        );
        inFlight.set(key, promise);
    }
    const image = await promise;
    if (image) entries.set(index, image);
    return image;
}
