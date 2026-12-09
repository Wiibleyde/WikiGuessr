import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

const COLORS = {
    danger: "bg-danger-light text-danger-text border-danger/20",
    success: "bg-success-light text-success-text border-success/20",
    warning: "bg-warning-light text-warning-text border-warning/20",
    primary: "bg-primary-light text-primary-text border-primary/20",
    neutral: "bg-page text-text-secondary border-border",
} as const;

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
    color?: keyof typeof COLORS;
}

export function Badge({
    color = "success",
    className,
    children,
    ...props
}: BadgeProps): ReactNode {
    return (
        <span
            className={cn(
                "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 font-semibold text-xs",
                COLORS[color],
                className,
            )}
            {...props}
        >
            {children}
        </span>
    );
}
