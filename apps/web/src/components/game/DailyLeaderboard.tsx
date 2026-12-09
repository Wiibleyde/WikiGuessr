import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { LeaderboardTable } from "@/components/leaderboard/LeaderboardTable";
import { todayLeaderboardQueryOptions } from "@/lib/queries";

export function DailyLeaderboard(): ReactNode {
    const { data } = useQuery(todayLeaderboardQueryOptions);
    if (!data || data.entries.length === 0) return null;
    return (
        <section
            aria-label={data.meta.label}
            className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm"
        >
            <h2 className="border-border border-b bg-page px-4 py-2.5 font-semibold text-sm text-text-secondary">
                <span aria-hidden="true">{data.meta.icon}</span>{" "}
                {data.meta.label}
            </h2>
            <LeaderboardTable meta={data.meta} entries={data.entries} />
        </section>
    );
}
