import { getPrisma } from "@wikiguessr/db/client";
import type {
    PushConfigResponse,
    PushPayload,
    PushSubscribeRequest,
} from "@wikiguessr/shared/push";
import { sendNotification, WebPushError } from "web-push";
import { getEnv } from "#api/env";
import { HttpError } from "#api/http/errors";
import { errorFields, log } from "#api/http/logger";
import { getDailyGame } from "#api/services/daily-game";
import { gameDayKey } from "#api/services/game-day";

export const PUSH_DISABLED_MESSAGE =
    "Les rappels ne sont pas disponibles sur ce serveur";

export const REMINDER_PAYLOAD: PushPayload = {
    title: "WikiGuessr",
    body: "L'article du jour est en ligne, à vous de le deviner !",
    url: "/",
};

// Past lunch the reminder is noise: the push service drops it rather than deliver it late.
const REMINDER_TTL_SECONDS = 6 * 3600;
const SEND_CONCURRENCY = 10;
const BATCH_SIZE = 500;
const SEND_TIMEOUT_MS = 10_000;

interface VapidKeys {
    publicKey: string;
    privateKey: string;
    subject: string;
}

function vapidKeys(): VapidKeys | null {
    const env = getEnv();
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return null;
    return {
        publicKey: env.VAPID_PUBLIC_KEY,
        privateKey: env.VAPID_PRIVATE_KEY,
        subject: env.VAPID_SUBJECT,
    };
}

export function isPushEnabled(): boolean {
    return vapidKeys() !== null;
}

export function getPushConfig(): PushConfigResponse {
    const keys = vapidKeys();
    return {
        enabled: keys !== null,
        publicKey: keys?.publicKey ?? null,
        reminderTime: getEnv().REMINDER_TIME,
    };
}

/** Upserts by endpoint. The account comes from the session only, and a signed-out call keeps the link. */
export async function saveSubscription(
    subscription: PushSubscribeRequest,
    userId: string | null,
): Promise<void> {
    if (!isPushEnabled()) throw new HttpError(503, PUSH_DISABLED_MESSAGE);
    const keys = {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
    };
    await getPrisma().pushSubscription.upsert({
        where: { endpoint: subscription.endpoint },
        create: { endpoint: subscription.endpoint, ...keys, userId },
        update: userId ? { ...keys, userId } : keys,
    });
}

export async function removeSubscription(endpoint: string): Promise<void> {
    await getPrisma().pushSubscription.deleteMany({ where: { endpoint } });
}

/** The device reported today's win: no reminder for it until tomorrow. */
export async function markPlayedToday(endpoint: string): Promise<void> {
    await getPrisma().pushSubscription.updateMany({
        where: { endpoint },
        data: { playedDay: gameDayKey() },
    });
}

// ─── Daily reminder ───────────────────────────────────────────────────────────

export interface PushTarget {
    endpoint: string;
    keys: { p256dh: string; auth: string };
}

/**
 * Delivers one push and answers the push service's HTTP status. Throws only when the service
 * could not be reached at all.
 */
export type PushSender = (
    target: PushTarget,
    payload: string,
    vapid: VapidKeys,
) => Promise<number>;

export const webPushSender: PushSender = async (target, payload, vapid) => {
    try {
        const result = await sendNotification(target, payload, {
            vapidDetails: vapid,
            TTL: REMINDER_TTL_SECONDS,
            urgency: "normal",
            // A device offline for two days gets one reminder, not two.
            topic: "daily",
            timeout: SEND_TIMEOUT_MS,
        });
        return result.statusCode;
    } catch (error) {
        if (error instanceof WebPushError) return error.statusCode;
        throw error;
    }
};

export interface ReminderReport {
    sent: number;
    failed: number;
    removed: number;
}

async function forEachConcurrently<T>(
    items: T[],
    concurrency: number,
    run: (item: T) => Promise<void>,
): Promise<void> {
    let next = 0;
    const worker = async (): Promise<void> => {
        while (next < items.length) {
            const item = items[next++] as T;
            await run(item);
        }
    };
    await Promise.all(
        Array.from({ length: Math.min(concurrency, items.length) }, worker),
    );
}

/**
 * The daily reminder: today's page first (a reminder must never announce a missing article),
 * then every subscription except devices that reported today's win and accounts that won it.
 */
export async function sendDailyReminder(
    sender: PushSender = webPushSender,
): Promise<ReminderReport> {
    const report: ReminderReport = { sent: 0, failed: 0, removed: 0 };
    const vapid = vapidKeys();
    if (!vapid) return report;
    const { dayKey, page } = await getDailyGame();
    const prisma = getPrisma();
    const payload = JSON.stringify(REMINDER_PAYLOAD);
    const where = {
        AND: [
            { OR: [{ playedDay: null }, { playedDay: { not: dayKey } }] },
            {
                OR: [
                    { userId: null },
                    {
                        user: {
                            gameResults: {
                                none: { dailyWikiPageId: page.id, won: true },
                            },
                        },
                    },
                ],
            },
        ],
    };
    let cursor: number | undefined;
    for (;;) {
        const batch = await prisma.pushSubscription.findMany({
            where,
            select: { id: true, endpoint: true, p256dh: true, auth: true },
            orderBy: { id: "asc" },
            take: BATCH_SIZE,
            ...(cursor === undefined
                ? {}
                : { cursor: { id: cursor }, skip: 1 }),
        });
        if (batch.length === 0) break;
        cursor = batch.at(-1)?.id;
        const sentIds: number[] = [];
        const goneIds: number[] = [];
        await forEachConcurrently(batch, SEND_CONCURRENCY, async (row) => {
            try {
                const status = await sender(
                    {
                        endpoint: row.endpoint,
                        keys: { p256dh: row.p256dh, auth: row.auth },
                    },
                    payload,
                    vapid,
                );
                if (status >= 200 && status < 300) sentIds.push(row.id);
                // 404/410: unsubscribed or expired, it never comes back.
                else if (status === 404 || status === 410) goneIds.push(row.id);
                else {
                    report.failed++;
                    log("warn", "push rejected", { status });
                }
            } catch (error) {
                report.failed++;
                log("warn", "push failed", errorFields(error));
            }
        });
        if (sentIds.length > 0) {
            await prisma.pushSubscription.updateMany({
                where: { id: { in: sentIds } },
                data: { lastSentAt: new Date() },
            });
        }
        if (goneIds.length > 0) {
            await prisma.pushSubscription.deleteMany({
                where: { id: { in: goneIds } },
            });
        }
        report.sent += sentIds.length;
        report.removed += goneIds.length;
        if (batch.length < BATCH_SIZE) break;
    }
    log("info", "daily reminder sent", { dayKey, ...report });
    return report;
}
