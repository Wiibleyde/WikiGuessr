import type { CoopEvent } from "@wikiguessr/shared/coop";
import { useEffect, useRef, useState } from "react";
import { reconnectDelayMs } from "@/lib/coop/backoff";

const PING_INTERVAL_MS = 25_000;

/** Close codes after which reconnecting is pointless. */
export const WS_CLOSE_UNAUTHORIZED = 4401;
export const WS_CLOSE_NOT_FOUND = 4404;

export type SocketStatus = "connecting" | "open" | "reconnecting" | "closed";

interface CoopSocketOptions {
    code: string;
    playerToken: string;
    onEvent: (event: CoopEvent) => void;
    /** Every (re)connection: events sent while disconnected are lost, so state is refetched. */
    onOpen: () => void;
    onFatalClose: (closeCode: number) => void;
}

function isCoopEvent(value: unknown): value is CoopEvent {
    return (
        typeof value === "object" &&
        value !== null &&
        "type" in value &&
        typeof value.type === "string" &&
        "payload" in value
    );
}

export function useCoopSocket({
    code,
    playerToken,
    onEvent,
    onOpen,
    onFatalClose,
}: CoopSocketOptions): SocketStatus {
    const [status, setStatus] = useState<SocketStatus>("connecting");
    const handlers = useRef({ onEvent, onOpen, onFatalClose });
    handlers.current = { onEvent, onOpen, onFatalClose };

    useEffect(() => {
        let socket: WebSocket | null = null;
        let attempt = 0;
        let retryTimer: ReturnType<typeof setTimeout> | undefined;
        let pingTimer: ReturnType<typeof setInterval> | undefined;
        let disposed = false;

        const connect = (): void => {
            clearTimeout(retryTimer);
            const protocol =
                window.location.protocol === "https:" ? "wss" : "ws";
            const url = `${protocol}://${window.location.host}/api/coop/${encodeURIComponent(code)}/ws?token=${encodeURIComponent(playerToken)}`;
            const ws = new WebSocket(url);
            socket = ws;
            setStatus(attempt === 0 ? "connecting" : "reconnecting");

            ws.onopen = () => {
                attempt = 0;
                setStatus("open");
                handlers.current.onOpen();
                pingTimer = setInterval(() => {
                    if (ws.readyState === WebSocket.OPEN) ws.send("ping");
                }, PING_INTERVAL_MS);
            };
            ws.onmessage = (message) => {
                if (typeof message.data !== "string" || message.data === "pong")
                    return;
                try {
                    const event: unknown = JSON.parse(message.data);
                    if (isCoopEvent(event)) handlers.current.onEvent(event);
                } catch {
                    // Not an event: ignored.
                }
            };
            ws.onclose = (event) => {
                clearInterval(pingTimer);
                if (disposed || socket !== ws) return;
                if (
                    event.code === WS_CLOSE_UNAUTHORIZED ||
                    event.code === WS_CLOSE_NOT_FOUND
                ) {
                    setStatus("closed");
                    handlers.current.onFatalClose(event.code);
                    return;
                }
                setStatus("reconnecting");
                retryTimer = setTimeout(connect, reconnectDelayMs(attempt));
                attempt += 1;
            };
        };

        // Back online or back to the tab: no need to wait out the backoff.
        const reconnectNow = (): void => {
            if (disposed || document.visibilityState === "hidden") return;
            if (socket && socket.readyState !== WebSocket.CLOSED) return;
            connect();
        };

        connect();
        window.addEventListener("online", reconnectNow);
        document.addEventListener("visibilitychange", reconnectNow);
        return () => {
            disposed = true;
            clearTimeout(retryTimer);
            clearInterval(pingTimer);
            window.removeEventListener("online", reconnectNow);
            document.removeEventListener("visibilitychange", reconnectNow);
            socket?.close(1000);
        };
    }, [code, playerToken]);

    return status;
}
