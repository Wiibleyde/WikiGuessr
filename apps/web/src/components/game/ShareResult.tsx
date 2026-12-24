import { Check, Share2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { type ShareInput, shareText } from "@/lib/game/share";

type Status = "idle" | "copied" | "failed";

function prefersShareSheet(): boolean {
    return (
        typeof navigator.share === "function" &&
        window.matchMedia("(pointer: coarse)").matches
    );
}

export function ShareResult(props: Omit<ShareInput, "url">): ReactNode {
    const [status, setStatus] = useState<Status>("idle");
    useEffect(() => {
        if (status === "idle") return;
        const timer = setTimeout(() => setStatus("idle"), 3000);
        return () => clearTimeout(timer);
    }, [status]);

    const share = async (): Promise<void> => {
        const text = shareText({ ...props, url: window.location.origin });
        if (prefersShareSheet()) {
            try {
                await navigator.share({ text });
                return;
            } catch (error) {
                if (error instanceof Error && error.name === "AbortError")
                    return;
            }
        }
        try {
            await navigator.clipboard.writeText(text);
            setStatus("copied");
        } catch {
            setStatus("failed");
        }
    };

    return (
        <div className="mt-2 flex flex-col items-center gap-1">
            <Button variant="outline" onClick={() => void share()}>
                {status === "copied" ? (
                    <Check aria-hidden="true" className="size-4" />
                ) : (
                    <Share2 aria-hidden="true" className="size-4" />
                )}
                {status === "copied"
                    ? "Résultat copié"
                    : "Partager mon résultat"}
            </Button>
            {status === "failed" && (
                <p role="alert" className="text-danger-text text-sm">
                    Le navigateur a refusé la copie. Réessayez.
                </p>
            )}
        </div>
    );
}
