import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

const VARIANTS = {
    primary:
        "bg-primary text-white shadow-sm hover:bg-primary-hover hover:shadow-md disabled:bg-primary/60",
    outline:
        "border border-border bg-surface text-text hover:bg-page disabled:text-muted",
    danger: "border border-danger/40 text-danger hover:bg-danger-light/60 disabled:opacity-60",
    dangerSolid:
        "bg-danger text-white shadow-sm hover:bg-danger-hover disabled:opacity-60 dark:text-slate-950",
    warning:
        "bg-warning text-slate-950 shadow-sm hover:bg-warning-hover disabled:opacity-60",
    ghost: "text-muted hover:bg-primary-light/50 hover:text-text",
    ghostActive: "bg-primary-light text-primary-text",
} as const;

const SIZES = {
    sm: "h-8 px-3 text-xs",
    md: "h-10 px-4 text-sm",
    lg: "h-12 px-6 text-base",
} as const;

export type ButtonVariant = keyof typeof VARIANTS;
export type ButtonSize = keyof typeof SIZES;

/** Shared by <Button> and links styled as buttons (a link never wraps a button). */
export function buttonClass(
    variant: ButtonVariant = "primary",
    size: ButtonSize = "md",
    className?: string,
): string {
    return cn(
        "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors duration-150 disabled:cursor-not-allowed",
        VARIANTS[variant],
        SIZES[size],
        className,
    );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    children: ReactNode;
}

export function Button({
    variant,
    size,
    className,
    type = "button",
    children,
    ...props
}: ButtonProps): ReactNode {
    return (
        <button
            type={type}
            className={buttonClass(variant, size, className)}
            {...props}
        >
            {children}
        </button>
    );
}
