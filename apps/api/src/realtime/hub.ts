import type { CoopEvent } from "@wikiguessr/shared/coop";
import { errorFields, log } from "#api/http/logger";

export interface TopicPublisher {
    publish(topic: string, data: string): number;
}

export interface LobbySocket {
    playerId: number;
    close(code: number, reason: string): void;
}

export function lobbyTopic(code: string): string {
    return `coop:${code}`;
}

/** WebSocket close codes the lobby socket uses besides the standard ones. */
export const WS_CLOSE = {
    /** The token is not a player of this lobby (or no longer is). */
    unauthorized: 4401,
    /** No lobby has this code. */
    notFound: 4404,
    /** The player left, or the lobby was deleted with its last player. */
    left: 4000,
} as const;

/**
 * Lobby events go out through Bun's native pub/sub, one topic per lobby. The hub also keeps the
 * open sockets per lobby, to close those of a player who leaves.
 */
class CoopHub {
    private publisher: TopicPublisher | null = null;
    private readonly lobbies = new Map<string, Set<LobbySocket>>();

    attach(publisher: TopicPublisher): void {
        this.publisher = publisher;
    }

    detach(): void {
        this.publisher = null;
        this.lobbies.clear();
    }

    publish(code: string, event: CoopEvent): void {
        const publisher = this.publisher;
        if (publisher === null) return;
        try {
            publisher.publish(lobbyTopic(code), JSON.stringify(event));
        } catch (error) {
            // A server stopping between two events throws here; the request must not fail.
            log("error", "coop publish failed", {
                code,
                ...errorFields(error),
            });
        }
    }

    register(code: string, socket: LobbySocket): void {
        let sockets = this.lobbies.get(code);
        if (!sockets) {
            sockets = new Set();
            this.lobbies.set(code, sockets);
        }
        sockets.add(socket);
    }

    unregister(code: string, socket: LobbySocket): void {
        const sockets = this.lobbies.get(code);
        if (!sockets) return;
        sockets.delete(socket);
        if (sockets.size === 0) this.lobbies.delete(code);
    }

    /** Closes the sockets of one player, or of the whole lobby when `playerId` is omitted. */
    disconnect(code: string, playerId?: number): void {
        const sockets = this.lobbies.get(code);
        if (!sockets) return;
        for (const socket of [...sockets]) {
            if (playerId !== undefined && socket.playerId !== playerId)
                continue;
            this.unregister(code, socket);
            socket.close(WS_CLOSE.left, "Joueur parti");
        }
    }
}

export const coopHub = new CoopHub();
