import type { ReactNode } from "react";

export function ProgressBar({ percentage }: { percentage: number }): ReactNode {
    return (
        <div
            className="h-2 w-full overflow-hidden rounded-full bg-subtle"
            role="progressbar"
            aria-valuenow={percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Article révélé"
        >
            <div
                className="h-full rounded-full bg-linear-to-r from-primary to-success transition-[width] duration-500"
                style={{ width: `${percentage}%` }}
            />
        </div>
    );
}
