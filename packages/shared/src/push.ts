// Daily reminder (Web Push): "the article of the day is out".

/**
 * GET /api/push/config: `publicKey` is the VAPID application server key, null when disabled;
 * `reminderTime` is the daily send time (`HH:MM`, French time).
 */
export interface PushConfigResponse {
    enabled: boolean;
    publicKey: string | null;
    reminderTime: string;
}

/** POST /api/push/subscribe: the browser's `PushSubscription.toJSON()` essentials. */
export interface PushSubscribeRequest {
    endpoint: string;
    keys: {
        p256dh: string;
        auth: string;
    };
}

/** POST /api/push/unsubscribe and /api/push/played. */
export interface PushEndpointRequest {
    endpoint: string;
}

/** What the service worker receives in a push event. */
export interface PushPayload {
    title: string;
    body: string;
    url: string;
}

export const PUSH_ENDPOINT_MAX_LENGTH = 2048;
export const PUSH_KEY_MAX_LENGTH = 256;
