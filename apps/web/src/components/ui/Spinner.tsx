import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Spinner({ className }: { className?: string }): ReactNode {
    return (
        <span
            aria-hidden="true"
            className={cn(
                "inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent",
                className,
            )}
        />
    );
}
