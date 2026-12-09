import { COOP_CODE_REGEX } from "@wikiguessr/shared/constants";
import { Elysia } from "elysia";
import {
    coopHub,
    type LobbySocket,
    lobbyTopic,
    WS_CLOSE,
} from "#api/realtime/hub";
import { findSocketPlayer } from "#api/services/coop";

const WS_IDLE_TIMEOUT_SECONDS = 60;
const WS_MAX_CLIENT_MESSAGE_BYTES = 1024;

type SocketAccess =
    | { ok: true; code: string; playerId: number }
    | { ok: false; closeCode: number; reason: string };

// Refusals are close codes rather than HTTP errors: a browser only reports a failed upgrade as
// 1006, while a close code tells the client to stop reconnecting.
async function authorizeSocket(
    rawCode: string,
    token: string,
): Promise<SocketAccess> {
    const code = rawCode.toUpperCase();
    if (!COOP_CODE_REGEX.test(code)) {
        return {
            ok: false,
            closeCode: WS_CLOSE.notFound,
            reason: "Lobby introuvable",
        };
    }
    const { lobbyFound, playerId } = await findSocketPlayer(code, token);
    if (!lobbyFound) {
        return {
            ok: false,
            closeCode: WS_CLOSE.notFound,
            reason: "Lobby introuvable",
        };
    }
    if (playerId === null) {
        return {
            ok: false,
            closeCode: WS_CLOSE.unauthorized,
            reason: "Joueur inconnu",
        };
    }
    return { ok: true, code, playerId };
}

const sockets = new WeakMap<object, { code: string; socket: LobbySocket }>();

// Server → client only: a client message is never relayed, so no player can forge an event.
// "ping" answers "pong", for clients telling a dead socket from a quiet lobby.
export const coopSocketRoutes = new Elysia({ name: "wikiguessr/coop-socket" })
    .onStart(({ server }) => {
        if (server !== null) coopHub.attach(server);
    })
    .onStop(() => coopHub.detach())
    .resolve(async ({ params, query }) => {
        const { code } = params as { code?: string };
        const { token } = query as { token?: string };
        return { access: await authorizeSocket(code ?? "", token ?? "") };
    })
    .ws("/coop/:code/ws", {
        idleTimeout: WS_IDLE_TIMEOUT_SECONDS,
        maxPayloadLength: WS_MAX_CLIENT_MESSAGE_BYTES,
        sendPings: true,
        open(ws) {
            const { access } = ws.data;
            if (!access.ok) {
                ws.close(access.closeCode, access.reason);
                return;
            }
            ws.subscribe(lobbyTopic(access.code));
            const raw = ws.raw;
            const socket: LobbySocket = {
                playerId: access.playerId,
                close: (code, reason) => raw.close(code, reason),
            };
            sockets.set(raw, { code: access.code, socket });
            coopHub.register(access.code, socket);
        },
        message(ws, message) {
            if (message === "ping") ws.send("pong");
        },
        close(ws) {
            const entry = sockets.get(ws.raw);
            if (!entry) return;
            sockets.delete(ws.raw);
            coopHub.unregister(entry.code, entry.socket);
        },
    });
