import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { LeaderboardCategoryId } from "@wikiguessr/shared/leaderboard";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { errorText } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/format";
import { leaderboardCategoryQueryOptions } from "@/lib/queries";
import { LeaderboardTable } from "./LeaderboardTable";

export function LeaderboardCategory({
    categoryId,
}: {
    categoryId: LeaderboardCategoryId;
}): ReactNode {
    const [open, setOpen] = useState(true);
    const [page, setPage] = useState(1);
    const panelId = useId();
    const { data, isPending, isError, error, isPlaceholderData } = useQuery({
        ...leaderboardCategoryQueryOptions(categoryId, page),
        placeholderData: keepPreviousData,
    });
    const meta = data?.meta;

    return (
        <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
            <h2>
                <button
                    type="button"
                    onClick={() => setOpen((value) => !value)}
                    aria-expanded={open}
                    aria-controls={panelId}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-page"
                >
                    <span className="flex min-w-0 items-center gap-3">
                        {meta ? (
                            <>
                                <span aria-hidden="true" className="text-xl">
                                    {meta.icon}
                                </span>
                                <span className="min-w-0">
                                    <span className="block font-heading font-semibold text-sm text-text">
                                        {meta.label}
                                    </span>
                                    <span className="block text-muted text-xs">
                                        {meta.description}
                                    </span>
                                </span>
                            </>
                        ) : (
                            <span className="h-8 w-48 animate-pulse rounded bg-subtle" />
                        )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                        {data && (
                            <Badge color="primary">
                                {plural(
                                    data.pagination.total,
                                    "joueur",
                                    "joueurs",
                                )}
                            </Badge>
                        )}
                        <ChevronDown
                            aria-hidden="true"
                            className={cn(
                                "size-4 text-muted transition-transform duration-200",
                                open && "rotate-180",
                            )}
                        />
                    </span>
                </button>
            </h2>

            <div id={panelId} hidden={!open} className="border-border border-t">
                {isPending ? (
                    <div className="flex justify-center py-6 text-primary">
                        <Spinner className="size-5" />
                    </div>
                ) : isError ? (
                    <p
                        role="alert"
                        className="py-6 text-center text-danger text-sm"
                    >
                        {errorText(error)}
                    </p>
                ) : (
                    <div
                        className={cn(
                            isPlaceholderData &&
                                "opacity-60 transition-opacity",
                        )}
                    >
                        <LeaderboardTable
                            meta={data.meta}
                            entries={data.entries}
                        />
                        <Pagination
                            page={page}
                            totalPages={data.pagination.totalPages}
                            onPageChange={setPage}
                            className="border-border border-t px-4 py-2"
                        />
                    </div>
                )}
            </div>
        </section>
    );
}
