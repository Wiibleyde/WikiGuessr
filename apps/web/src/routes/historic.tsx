import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { HistoricCalendar } from "@/components/historic/HistoricCalendar";
import { HistoricEntry } from "@/components/historic/HistoricEntry";
import { NoData } from "@/components/ui/NoData";
import { Pagination } from "@/components/ui/Pagination";
import { Spinner } from "@/components/ui/Spinner";
import { errorText } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { historicDatesQueryOptions, historicQueryOptions } from "@/lib/queries";
import { seo } from "@/lib/seo";

interface HistoricSearch {
    page?: number;
    date?: string;
}

export const Route = createFileRoute("/historic")({
    validateSearch: (search: Record<string, unknown>): HistoricSearch => {
        const page = Number(search.page);
        const date =
            typeof search.date === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(search.date)
                ? search.date
                : undefined;
        return {
            ...(Number.isInteger(page) && page > 1 ? { page } : {}),
            ...(date ? { date } : {}),
        };
    },
    loaderDeps: ({ search }) => ({ page: search.page ?? 1, date: search.date }),
    loader: ({ context, deps }) =>
        Promise.all([
            context.queryClient.prefetchQuery(
                historicQueryOptions(deps.page, deps.date),
            ),
            context.queryClient.prefetchQuery(historicDatesQueryOptions),
        ]),
    head: () => ({
        meta: seo({
            title: "Historique",
            description:
                "Les dernières pages Wikipédia à deviner dans WikiGuessr.",
        }),
    }),
    component: HistoricPage,
});

function HistoricPage(): ReactNode {
    const { page = 1, date } = Route.useSearch();
    const navigate = Route.useNavigate();
    const list = useQuery({
        ...historicQueryOptions(page, date),
        placeholderData: keepPreviousData,
    });
    const dates = useQuery(historicDatesQueryOptions);

    return (
        <div className="mx-auto w-full max-w-5xl animate-fade-in px-4 py-8">
            <header className="mb-6 text-center">
                <h1 className="font-bold font-heading text-2xl text-text">
                    <span aria-hidden="true" className="mr-2">
                        🕒
                    </span>
                    Historique
                </h1>
                <p className="mt-1 text-muted text-sm">
                    Découvrez les dernières pages Wikipédia qui ont été devinées
                    dans WikiGuessr.
                </p>
            </header>

            <div className="flex flex-col items-start gap-6 lg:flex-row">
                <div className="w-full shrink-0 sm:mx-auto sm:max-w-sm lg:mx-0 lg:w-72">
                    {dates.data ? (
                        <HistoricCalendar
                            availableDates={dates.data.dates}
                            selectedDate={date ?? null}
                            onSelect={(next) =>
                                navigate({
                                    search: next ? { date: next } : {},
                                    replace: true,
                                })
                            }
                        />
                    ) : (
                        <div className="h-80 animate-pulse rounded-xl border border-border bg-surface" />
                    )}
                </div>

                <div className="w-full min-w-0 flex-1 space-y-4">
                    {list.isPending ? (
                        <div className="flex justify-center py-12 text-primary">
                            <Spinner className="size-6" />
                        </div>
                    ) : list.isError ? (
                        <p
                            role="alert"
                            className="rounded-xl border border-danger/20 bg-danger-light/50 p-4 text-center text-danger-text text-sm"
                        >
                            Impossible de charger l'historique.{" "}
                            {errorText(list.error)}
                        </p>
                    ) : list.data.entries.length === 0 ? (
                        <NoData
                            message={
                                date
                                    ? "Aucune page pour ce jour."
                                    : "Aucune page disponible."
                            }
                        />
                    ) : (
                        <ul
                            className={cn(
                                "space-y-3",
                                list.isPlaceholderData && "opacity-60",
                            )}
                        >
                            {list.data.entries.map((entry) => (
                                <HistoricEntry key={entry.id} page={entry} />
                            ))}
                        </ul>
                    )}
                    {list.data && (
                        <Pagination
                            page={list.data.pagination.page}
                            totalPages={list.data.pagination.totalPages}
                            onPageChange={(next) =>
                                navigate({
                                    search: (prev) => ({
                                        ...prev,
                                        page: next > 1 ? next : undefined,
                                    }),
                                })
                            }
                        />
                    )}
                </div>
            </div>
        </div>
    );
}
