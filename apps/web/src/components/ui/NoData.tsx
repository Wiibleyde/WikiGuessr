import type { ReactNode } from "react";

export function NoData({ message }: { message: string }): ReactNode {
    return (
        <div className="flex min-h-[30vh] flex-col items-center justify-center rounded-xl border border-border border-dashed px-6 py-10 text-center">
            <span aria-hidden="true" className="mb-3 select-none text-3xl">
                📭
            </span>
            <p className="text-muted text-sm">{message}</p>
        </div>
    );
}
