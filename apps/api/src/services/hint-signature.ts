import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "#api/env";

export const HINT_IMAGE_PATH = "/api/game/hint/image";

function signature(dayKey: string, index: number): Buffer {
    return createHmac("sha256", getEnv().BETTER_AUTH_SECRET)
        .update(`hint-image:${dayKey}:${index}`)
        .digest();
}

/**
 * The image route only serves what /game/hint unlocked: its URL carries an HMAC over the game
 * day and the index, valid for that whole day.
 */
export function signHint(dayKey: string, index: number): string {
    return signature(dayKey, index).toString("base64url");
}

export function verifyHint(
    dayKey: string,
    index: number,
    sig: string,
): boolean {
    const expected = signature(dayKey, index);
    const given = Buffer.from(sig, "base64url");
    return given.length === expected.length && timingSafeEqual(given, expected);
}

export function hintImageUrl(dayKey: string, index: number): string {
    return `${HINT_IMAGE_PATH}?index=${index}&sig=${signHint(dayKey, index)}`;
}
