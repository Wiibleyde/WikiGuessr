import {
    PUSH_ENDPOINT_MAX_LENGTH,
    PUSH_KEY_MAX_LENGTH,
} from "@wikiguessr/shared/push";
import { Elysia } from "elysia";
import { z } from "zod";
import { authPlugin } from "#api/auth/plugin";
import {
    clientAddress,
    enforceRateLimit,
    RateLimiter,
} from "#api/http/rate-limit";
import {
    getPushConfig,
    markPlayedToday,
    removeSubscription,
    saveSubscription,
} from "#api/services/push";

// A browser subscribes once and reports a win once a day: a handful of calls per visit.
export const pushRateLimiter = new RateLimiter({
    capacity: 10,
    refillPerSecond: 0.2,
});

const endpoint = z
    .url({ protocol: /^https$/, error: "Adresse d'abonnement invalide" })
    .max(PUSH_ENDPOINT_MAX_LENGTH, "Adresse d'abonnement trop longue");

const key = z
    .string()
    .min(1)
    .max(PUSH_KEY_MAX_LENGTH)
    .regex(/^[A-Za-z0-9_-]+=*$/, "Clé d'abonnement invalide");

const endpointBody = z.object({ endpoint });

const SUCCESS = { success: true as const };

export const pushRoutes = new Elysia({
    name: "wikiguessr/push",
    prefix: "/push",
})
    .use(authPlugin)
    .get("/config", () => getPushConfig())
    .onBeforeHandle(({ request, server }) => {
        if (request.method === "POST") {
            enforceRateLimit(pushRateLimiter, clientAddress(request, server));
        }
    })
    .post(
        "/subscribe",
        async ({ user, body }) => {
            await saveSubscription(body, user?.id ?? null);
            return SUCCESS;
        },
        {
            optionalAuth: true,
            body: z.object({
                endpoint,
                keys: z.object({ p256dh: key, auth: key }),
            }),
        },
    )
    .post(
        "/unsubscribe",
        async ({ body }) => {
            await removeSubscription(body.endpoint);
            return SUCCESS;
        },
        { body: endpointBody },
    )
    .post(
        "/played",
        async ({ body }) => {
            await markPlayedToday(body.endpoint);
            return SUCCESS;
        },
        { body: endpointBody },
    );
