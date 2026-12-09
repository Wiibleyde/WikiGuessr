import { queryOptions } from "@tanstack/react-query";
import type { PushSubscribeRequest } from "@wikiguessr/shared/push";
import {
    fetchPushConfig,
    postPushEndpoint,
    postPushSubscribe,
} from "./api/endpoints";

// Browser-only helpers for the daily reminder. Every function expects to run after hydration.

const SW_URL = "/sw.js";

export const pushConfigQueryOptions = queryOptions({
    queryKey: ["push-config"],
    queryFn: fetchPushConfig,
    staleTime: Number.POSITIVE_INFINITY,
});

/**
 * - `unsupported`: no Web Push in this browser.
 * - `install`: iOS/iPadOS Safari outside the home screen, where Apple hides the Push API.
 * - `denied`: the user blocked notifications for the site.
 * - `on` / `off`: whether this browser holds a subscription.
 */
export type PushState = "unsupported" | "install" | "denied" | "on" | "off";

function isPushSupported(): boolean {
    return (
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
    );
}

function isAppleMobile(): boolean {
    // iPadOS reports itself as a Mac; only its touch screen gives it away.
    return (
        /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.userAgent.includes("Macintosh") &&
            navigator.maxTouchPoints > 1)
    );
}

function isStandalone(): boolean {
    return (
        window.matchMedia("(display-mode: standalone)").matches ||
        ("standalone" in navigator && navigator.standalone === true)
    );
}

async function currentSubscription(): Promise<PushSubscription | null> {
    const registration = await navigator.serviceWorker.getRegistration("/");
    return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function getPushState(): Promise<PushState> {
    if (!isPushSupported()) {
        return isAppleMobile() && !isStandalone() ? "install" : "unsupported";
    }
    if (Notification.permission === "denied") return "denied";
    if (Notification.permission !== "granted") return "off";
    return (await currentSubscription()) ? "on" : "off";
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
    const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function sameKey(key: ArrayBuffer | null, expected: Uint8Array): boolean {
    if (!key || key.byteLength !== expected.length) return false;
    const bytes = new Uint8Array(key);
    return bytes.every((byte, i) => byte === expected[i]);
}

function toRequest(subscription: PushSubscription): PushSubscribeRequest {
    const { endpoint, keys } = subscription.toJSON();
    if (!endpoint || !keys?.p256dh || !keys.auth) {
        throw new Error("Abonnement incomplet");
    }
    return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/**
 * Asks for permission, subscribes this browser and registers it with the API. Answers the
 * resulting state: `denied` when the user refuses.
 */
export async function enablePush(publicKey: string): Promise<PushState> {
    const permission = await Notification.requestPermission();
    if (permission === "denied") return "denied";
    if (permission !== "granted") return "off";
    await navigator.serviceWorker.register(SW_URL, { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    const applicationServerKey = base64UrlToBytes(publicKey);
    let subscription = await registration.pushManager.getSubscription();
    // Subscribed under a previous server key (rotated VAPID pair): the push service would refuse it.
    if (
        subscription &&
        !sameKey(
            subscription.options.applicationServerKey,
            applicationServerKey,
        )
    ) {
        await subscription.unsubscribe();
        subscription = null;
    }
    subscription ??= await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
    });
    await postPushSubscribe(toRequest(subscription));
    return "on";
}

export async function disablePush(): Promise<void> {
    const subscription = await currentSubscription();
    if (!subscription) return;
    await postPushEndpoint("unsubscribe", subscription.endpoint);
    await subscription.unsubscribe();
}

let linked = false;

/**
 * Signed in with an existing subscription: subscribing again attaches it to the account, so a
 * win on another device also skips this one's reminder. Once per page load.
 */
export async function linkPushToAccount(): Promise<void> {
    if (linked || !isPushSupported()) return;
    linked = true;
    const subscription = await currentSubscription();
    if (subscription) await postPushSubscribe(toRequest(subscription));
}

/**
 * Today's article is solved on this browser: the API skips its reminder for the rest of the day.
 * Best effort: a lost marker costs one unneeded reminder, never a failed win.
 */
export async function reportPlayedToday(): Promise<void> {
    if (!isPushSupported()) return;
    try {
        const subscription = await currentSubscription();
        if (subscription) {
            await postPushEndpoint("played", subscription.endpoint);
        }
    } catch {
        // See above: nothing to recover.
    }
}
