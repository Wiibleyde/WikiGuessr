import { Check, Copy, Link2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { cn } from "@/lib/cn";

type Copied = "code" | "link" | null;

function useCopy(): [
    Copied,
    (what: Exclude<Copied, null>, text: string) => void,
] {
    const [copied, setCopied] = useState<Copied>(null);
    useEffect(() => {
        if (copied === null) return;
        const timer = setTimeout(() => setCopied(null), 2000);
        return () => clearTimeout(timer);
    }, [copied]);
    const copy = (what: Exclude<Copied, null>, text: string): void => {
        navigator.clipboard.writeText(text).then(
            () => setCopied(what),
            () => setCopied(null),
        );
    };
    return [copied, copy];
}

interface CoopCodeShareProps {
    code: string;
    /** "full" for the waiting room, "compact" for the in-game bar. */
    variant?: "full" | "compact";
}

export function CoopCodeShare({
    code,
    variant = "full",
}: CoopCodeShareProps): ReactNode {
    const [copied, copy] = useCopy();
    const copyLink = (): void =>
        copy("link", `${window.location.origin}/coop/${code}`);
    const compact = variant === "compact";

    return (
        <div
            className={cn(
                compact
                    ? "flex flex-wrap items-center gap-2 text-sm"
                    : "rounded-xl border border-border bg-surface p-6 text-center shadow-sm",
            )}
        >
            {!compact && (
                <p className="mb-2 text-muted text-sm">Code du lobby</p>
            )}
            <button
                type="button"
                onClick={() => copy("code", code)}
                aria-label={`Copier le code ${code.split("").join(" ")}`}
                className={cn(
                    "inline-flex items-center gap-2 rounded-lg border border-border bg-page transition-colors hover:bg-subtle",
                    compact ? "h-9 px-3" : "px-6 py-3",
                )}
            >
                <span
                    className={cn(
                        "font-bold font-heading text-text",
                        compact
                            ? "tracking-[0.2em]"
                            : "text-3xl tracking-[0.3em]",
                    )}
                >
                    {code}
                </span>
                {copied === "code" ? (
                    <Check aria-hidden="true" className="size-4 text-success" />
                ) : (
                    <Copy aria-hidden="true" className="size-4 text-muted" />
                )}
            </button>
            {!compact && (
                <p className="mt-4 text-muted text-sm">
                    Partagez ce code avec vos amis pour qu'ils vous rejoignent.
                </p>
            )}
            <button
                type="button"
                onClick={copyLink}
                className={cn(
                    "inline-flex items-center gap-2 rounded-lg border border-primary/20 bg-primary-light font-medium text-primary-text transition-colors hover:bg-primary-light/70",
                    compact ? "h-9 px-3 text-sm" : "mt-4 h-10 px-4 text-sm",
                )}
            >
                <Link2 aria-hidden="true" className="size-4" />
                {compact ? "Lien" : "Copier le lien d'invitation"}
            </button>
            <span role="status" className="sr-only">
                {copied === "code"
                    ? "Code copié"
                    : copied === "link"
                      ? "Lien copié"
                      : ""}
            </span>
            {copied && (
                <span aria-hidden="true" className="text-success-text text-xs">
                    {copied === "code" ? "Code copié !" : "Lien copié !"}
                </span>
            )}
        </div>
    );
}
