// WikiGuessr service worker: the daily reminder only (no offline cache).

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
    event.waitUntil(self.clients.claim()),
);

self.addEventListener("push", (event) => {
    let payload = {};
    try {
        payload = event.data ? event.data.json() : {};
    } catch {
        // Not JSON: the defaults below still say something useful.
    }
    const title = payload.title || "WikiGuessr";
    event.waitUntil(
        self.registration.showNotification(title, {
            body: payload.body || "L'article du jour est en ligne !",
            icon: "/logo-wikiguessr.png",
            badge: "/logo-wikiguessr.png",
            tag: "daily",
            lang: "fr",
            data: { url: payload.url || "/" },
        }),
    );
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const url = new URL(
        event.notification.data?.url || "/",
        self.location.origin,
    ).href;
    event.waitUntil(
        (async () => {
            const windows = await self.clients.matchAll({
                type: "window",
                includeUncontrolled: true,
            });
            const open = windows.find(
                (client) => new URL(client.url).origin === self.location.origin,
            );
            if (open) {
                await open.focus();
                if (open.url !== url && "navigate" in open) {
                    await open.navigate(url);
                }
                return;
            }
            await self.clients.openWindow(url);
        })(),
    );
});
