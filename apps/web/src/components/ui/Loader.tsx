import type { CSSProperties, ReactNode } from "react";

const SHIMMER: CSSProperties = {
    background:
        "linear-gradient(90deg, var(--color-subtle) 25%, var(--color-border) 50%, var(--color-subtle) 75%)",
    backgroundSize: "200% 100%",
};

export function Loader({ message }: { message: string }): ReactNode {
    return (
        <output
            className="flex min-h-[60vh] w-full items-center justify-center px-6"
            aria-live="polite"
        >
            <div className="text-center">
                <div className="relative mx-auto mb-8 size-24">
                    <div className="absolute inset-0 rounded-full border-4 border-subtle" />
                    <div className="absolute inset-0 animate-spin rounded-full border-4 border-subtle border-t-primary" />
                    <div className="absolute inset-0 flex items-center justify-center">
                        <span
                            aria-hidden="true"
                            className="select-none text-3xl"
                        >
                            📖
                        </span>
                    </div>
                </div>
                <p className="mb-6 font-bold text-text text-xl tracking-tight">
                    {message}
                </p>
                <div
                    aria-hidden="true"
                    className="mx-auto flex max-w-xs flex-col gap-2"
                >
                    <div
                        className="h-3 animate-shimmer rounded-full"
                        style={SHIMMER}
                    />
                    <div
                        className="mx-auto h-3 w-4/5 animate-shimmer rounded-full"
                        style={SHIMMER}
                    />
                    <div
                        className="mx-auto h-3 w-3/5 animate-shimmer rounded-full"
                        style={SHIMMER}
                    />
                </div>
            </div>
        </output>
    );
}
