import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import {
    disablePush,
    enablePush,
    getPushState,
    linkPushToAccount,
    type PushState,
    pushConfigQueryOptions,
} from "@/lib/push";
import { useSessionUser } from "@/lib/session";

const PUSH_STATE_KEY = ["push-state"] as const;
const MESSAGE_MS = 6000;

const INSTALL_MESSAGE =
    "Ajoutez WikiGuessr à l'écran d'accueil (Partager → Sur l'écran d'accueil) pour recevoir les rappels.";
const DENIED_MESSAGE =
    "Notifications bloquées : autorisez-les pour WikiGuessr dans les réglages du navigateur.";

/** "09:00" → "9 h", "09:30" → "9 h 30". */
function frenchTime(hhmm: string): string {
    const [hour = "9", minute = "00"] = hhmm.split(":");
    return `${Number(hour)} h${minute === "00" ? "" : ` ${minute}`}`;
}

/** The daily reminder bell, shown once the browser and the API both support it. */
export function ReminderToggle(): ReactNode {
    const queryClient = useQueryClient();
    const { user } = useSessionUser();
    const { data: config } = useQuery(pushConfigQueryOptions);
    // The browser alone knows: never asked during SSR, so the first client render matches it.
    const { data: state } = useQuery({
        queryKey: PUSH_STATE_KEY,
        queryFn: getPushState,
        enabled: config?.enabled === true,
        staleTime: Number.POSITIVE_INFINITY,
    });
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const wrapper = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (user && state === "on") void linkPushToAccount().catch(() => {});
    }, [user, state]);

    useEffect(() => {
        if (!message) return;
        const timer = setTimeout(() => setMessage(null), MESSAGE_MS);
        const close = (event: PointerEvent | KeyboardEvent): void => {
            if (event instanceof KeyboardEvent && event.key !== "Escape") {
                return;
            }
            if (
                event instanceof PointerEvent &&
                wrapper.current?.contains(event.target as Node)
            ) {
                return;
            }
            setMessage(null);
        };
        document.addEventListener("pointerdown", close);
        document.addEventListener("keydown", close);
        return () => {
            clearTimeout(timer);
            document.removeEventListener("pointerdown", close);
            document.removeEventListener("keydown", close);
        };
    }, [message]);

    if (!config?.enabled || !config.publicKey || !state) return null;
    if (state === "unsupported") return null;

    const publicKey = config.publicKey;
    const time = frenchTime(config.reminderTime);
    const label = `Me rappeler l'article du jour (${time})`;
    const on = state === "on";
    const blocked = state === "install" || state === "denied";
    const title = on
        ? `Rappel quotidien activé (${time}), cliquer pour le désactiver`
        : state === "denied"
          ? DENIED_MESSAGE
          : label;

    const setState = (next: PushState): void => {
        queryClient.setQueryData(PUSH_STATE_KEY, next);
    };

    const toggle = async (): Promise<void> => {
        if (state === "install") return setMessage(INSTALL_MESSAGE);
        if (state === "denied") return setMessage(DENIED_MESSAGE);
        setBusy(true);
        try {
            if (on) {
                await disablePush();
                setState("off");
                setMessage("Rappel quotidien désactivé.");
                return;
            }
            const next = await enablePush(publicKey);
            setState(next);
            setMessage(
                next === "on"
                    ? `Rappel activé : rendez-vous chaque jour à ${time} !`
                    : next === "denied"
                      ? DENIED_MESSAGE
                      : null,
            );
        } catch (error) {
            setMessage(
                error instanceof ApiError
                    ? error.message
                    : "Impossible d'activer les notifications sur ce navigateur.",
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <div ref={wrapper} className="relative">
            <button
                type="button"
                onClick={() => void toggle()}
                disabled={busy}
                aria-label={label}
                aria-pressed={on}
                title={title}
                className={cn(
                    "flex size-10 items-center justify-center rounded-lg transition-colors hover:bg-page disabled:cursor-wait",
                    on ? "text-primary" : "text-muted hover:text-text",
                    blocked && "opacity-60",
                )}
            >
                {on ? (
                    <Bell aria-hidden="true" className="size-[18px]" />
                ) : (
                    <BellOff aria-hidden="true" className="size-[18px]" />
                )}
            </button>
            <div
                role="status"
                aria-live="polite"
                className={cn(
                    "absolute top-full right-0 z-10 mt-2 w-64 rounded-lg border border-border bg-surface p-3 text-sm text-text shadow-lg",
                    message ? "block animate-fade-in" : "hidden",
                )}
            >
                {message}
            </div>
        </div>
    );
}
