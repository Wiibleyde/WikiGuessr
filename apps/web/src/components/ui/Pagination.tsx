import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface PaginationProps {
    page: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    className?: string;
}

/** Page numbers around the current one, with gaps: 1 … 4 5 6 … 12. */
function pageItems(page: number, totalPages: number): (number | "gap")[] {
    const pages = new Set([1, totalPages, page - 1, page, page + 1]);
    const sorted = [...pages]
        .filter((n) => n >= 1 && n <= totalPages)
        .sort((a, b) => a - b);
    const items: (number | "gap")[] = [];
    for (const [i, n] of sorted.entries()) {
        const prev = sorted[i - 1];
        if (prev !== undefined && n - prev > 1) items.push("gap");
        items.push(n);
    }
    return items;
}

const ARROW =
    "flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-page hover:text-text disabled:pointer-events-none disabled:opacity-30";

export function Pagination({
    page,
    totalPages,
    onPageChange,
    className,
}: PaginationProps): ReactNode {
    if (totalPages <= 1) return null;
    const items = pageItems(page, totalPages);
    return (
        <nav
            aria-label="Pagination"
            className={cn("flex items-center justify-center gap-1", className)}
        >
            <button
                type="button"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
                className={ARROW}
                aria-label="Page précédente"
            >
                <ChevronLeft aria-hidden="true" className="size-4" />
            </button>
            {items.map((item, i) =>
                item === "gap" ? (
                    <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: gaps have no identity of their own
                        key={`gap-${i}`}
                        aria-hidden="true"
                        className="px-1 text-muted text-xs"
                    >
                        …
                    </span>
                ) : (
                    <button
                        key={item}
                        type="button"
                        onClick={() => onPageChange(item)}
                        aria-current={item === page ? "page" : undefined}
                        aria-label={`Page ${item}`}
                        className={cn(
                            "size-9 rounded-lg font-medium text-xs transition-colors",
                            item === page
                                ? "bg-primary text-white"
                                : "text-muted hover:bg-page hover:text-text",
                        )}
                    >
                        {item}
                    </button>
                ),
            )}
            <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => onPageChange(page + 1)}
                className={ARROW}
                aria-label="Page suivante"
            >
                <ChevronRight aria-hidden="true" className="size-4" />
            </button>
        </nav>
    );
}
