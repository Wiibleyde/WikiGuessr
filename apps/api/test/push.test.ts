import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    test,
} from "bun:test";
import { getPrisma } from "@wikiguessr/db/client";
import type { PushConfigResponse } from "@wikiguessr/shared/push";
import { generateVAPIDKeys } from "web-push";
import { getEnv } from "#api/env";
import { pushRateLimiter } from "#api/routes/push";
import {
    type PushSender,
    REMINDER_PAYLOAD,
    sendDailyReminder,
} from "#api/services/push";
import {
    cleanupDailyPages,
    cleanupUsers,
    createDailyPage,
    createUser,
    isDatabaseReachable,
    RUN_ID,
    randomIp,
    send,
    travelBack,
    travelTo,
} from "./helpers";

const connected = await isDatabaseReachable();

const TODAY = "2099-05-14";
const KEYS = {
    p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
    auth: "tBHItJI5svbpez7KI4CCXg",
};

function endpointOf(name: string): string {
    return `https://push.example.test/${RUN_ID}/${name}`;
}

const env = getEnv();
const initialVapid = {
    publicKey: env.VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
};

function setVapid(keys: { publicKey?: string; privateKey?: string }): void {
    env.VAPID_PUBLIC_KEY = keys.publicKey;
    env.VAPID_PRIVATE_KEY = keys.privateKey;
}

function subscribe(name: string, headers: Record<string, string> = {}) {
    return send(
        "POST",
        "/api/push/subscribe",
        {
            endpoint: endpointOf(name),
            keys: KEYS,
        },
        { "x-forwarded-for": randomIp(), ...headers },
    );
}

function findRow(name: string) {
    return getPrisma().pushSubscription.findUnique({
        where: { endpoint: endpointOf(name) },
    });
}

beforeEach(() => pushRateLimiter.reset());

test("GET /push/config reports the reminder disabled without VAPID keys", async () => {
    setVapid({});
    try {
        const { status, body } = await send<PushConfigResponse>(
            "GET",
            "/api/push/config",
        );
        expect(status).toBe(200);
        expect(body).toEqual({
            enabled: false,
            publicKey: null,
            reminderTime: env.REMINDER_TIME,
        });
    } finally {
        setVapid(initialVapid);
    }
});

describe.skipIf(!connected)("daily push reminder", () => {
    const vapid = generateVAPIDKeys();

    beforeAll(async () => {
        setVapid(vapid);
        travelTo(TODAY);
        await createDailyPage({ dayKey: TODAY });
    });

    afterAll(async () => {
        await getPrisma().pushSubscription.deleteMany({
            where: { endpoint: { startsWith: endpointOf("") } },
        });
        await cleanupUsers();
        await cleanupDailyPages();
        travelBack();
        setVapid(initialVapid);
    });

    test("GET /push/config exposes the public key", async () => {
        const { body } = await send<PushConfigResponse>(
            "GET",
            "/api/push/config",
        );
        expect(body).toEqual({
            enabled: true,
            publicKey: vapid.publicKey,
            reminderTime: env.REMINDER_TIME,
        });
    });

    test("POST /push/subscribe rejects what is not a push subscription", async () => {
        for (const body of [
            { endpoint: "http://push.example.test/x", keys: KEYS },
            { endpoint: endpointOf("bad-key"), keys: { ...KEYS, auth: "a b" } },
            { endpoint: endpointOf("no-keys") },
            {
                endpoint: `https://push.example.test/${"x".repeat(2100)}`,
                keys: KEYS,
            },
        ]) {
            const { status } = await send("POST", "/api/push/subscribe", body);
            expect(status).toBe(400);
        }
    });

    test("POST /push/subscribe upserts by endpoint and links the session's account", async () => {
        const user = await createUser("push");
        expect((await subscribe("linked")).status).toBe(200);
        expect((await findRow("linked"))?.userId).toBeNull();

        expect((await subscribe("linked", user.headers)).status).toBe(200);
        const linked = await findRow("linked");
        expect(linked?.userId).toBe(user.id);

        // Signed out again: same row, the link stays.
        expect((await subscribe("linked")).status).toBe(200);
        const again = await findRow("linked");
        expect(again?.id).toBe(linked?.id as number);
        expect(again?.userId).toBe(user.id);
    });

    test("POST /push/subscribe answers 503 when the reminder is disabled", async () => {
        setVapid({});
        try {
            expect((await subscribe("disabled")).status).toBe(503);
            expect(await findRow("disabled")).toBeNull();
        } finally {
            setVapid(vapid);
        }
    });

    test("POST /push/unsubscribe deletes the row", async () => {
        await subscribe("gone");
        const { status } = await send("POST", "/api/push/unsubscribe", {
            endpoint: endpointOf("gone"),
        });
        expect(status).toBe(200);
        expect(await findRow("gone")).toBeNull();
    });

    test("POST /push/played marks today's game day", async () => {
        await subscribe("played");
        const { status } = await send("POST", "/api/push/played", {
            endpoint: endpointOf("played"),
        });
        expect(status).toBe(200);
        expect((await findRow("played"))?.playedDay).toBe(TODAY);
    });

    test("the daily reminder skips today's players and winners, and drops expired subscriptions", async () => {
        const pageId = (
            await getPrisma().dailyWikiPage.findUniqueOrThrow({
                where: { date: new Date(`${TODAY}T00:00:00.000Z`) },
            })
        ).id;
        const winner = await createUser("winner");
        const loser = await createUser("loser");
        await getPrisma().gameResult.create({
            data: {
                userId: winner.id,
                dailyWikiPageId: pageId,
                guessCount: 4,
                won: true,
            },
        });
        await subscribe("anonymous");
        await subscribe("winner", winner.headers);
        await subscribe("loser", loser.headers);
        await subscribe("played-today");
        await send("POST", "/api/push/played", {
            endpoint: endpointOf("played-today"),
        });
        await subscribe("played-yesterday");
        await getPrisma().pushSubscription.update({
            where: { endpoint: endpointOf("played-yesterday") },
            data: { playedDay: "2099-05-13" },
        });
        await subscribe("expired");

        const received: string[] = [];
        const sender: PushSender = async (target, payload, keys) => {
            if (!target.endpoint.startsWith(endpointOf(""))) return 500;
            received.push(target.endpoint.slice(endpointOf("").length));
            expect(JSON.parse(payload)).toEqual(REMINDER_PAYLOAD);
            expect(target.keys).toEqual(KEYS);
            expect(keys.publicKey).toBe(vapid.publicKey);
            return target.endpoint === endpointOf("expired") ? 410 : 201;
        };
        const report = await sendDailyReminder(sender);

        expect(received.sort()).toEqual([
            "anonymous",
            "expired",
            "linked",
            "loser",
            "played-yesterday",
        ]);
        expect(report.removed).toBeGreaterThanOrEqual(1);
        expect(report.sent).toBeGreaterThanOrEqual(4);
        expect(await findRow("expired")).toBeNull();
        expect((await findRow("anonymous"))?.lastSentAt).toBeInstanceOf(Date);
        expect((await findRow("winner"))?.lastSentAt).toBeNull();
        expect((await findRow("played-today"))?.lastSentAt).toBeNull();
    });
});
