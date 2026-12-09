import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import { cn } from "@/lib/cn";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    ref?: Ref<HTMLInputElement>;
}

export function Input({
    className,
    type = "text",
    ...props
}: InputProps): ReactNode {
    return (
        <input
            type={type}
            className={cn(
                "h-10 min-w-0 rounded-lg border border-border bg-surface px-3 text-base text-text transition-colors placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-60 sm:px-4 sm:text-sm",
                className,
            )}
            {...props}
        />
    );
}
