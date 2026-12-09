import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface PageLayoutProps {
    title: string;
    subtitle?: string;
    icon?: string;
    children: ReactNode;
    width?: "md" | "lg";
}

export function PageLayout({
    title,
    subtitle,
    icon,
    children,
    width = "md",
}: PageLayoutProps): ReactNode {
    return (
        <div
            className={cn(
                "mx-auto w-full animate-fade-in px-4 py-8",
                width === "md" ? "max-w-3xl" : "max-w-5xl",
            )}
        >
            <header className="mb-6 text-center">
                <h1 className="font-bold font-heading text-2xl text-text">
                    {icon && (
                        <span aria-hidden="true" className="mr-2">
                            {icon}
                        </span>
                    )}
                    {title}
                </h1>
                {subtitle && (
                    <p className="mt-1 text-muted text-sm">{subtitle}</p>
                )}
            </header>
            <div className="space-y-4">{children}</div>
        </div>
    );
}
