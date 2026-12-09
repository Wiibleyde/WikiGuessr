import type {
    LeaderboardCategoryMeta,
    LeaderboardEntry,
} from "@wikiguessr/shared/leaderboard";
import type { ReactNode } from "react";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { cn } from "@/lib/cn";

const RANK_BADGES: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };

interface LeaderboardTableProps {
    meta: LeaderboardCategoryMeta;
    entries: LeaderboardEntry[];
}

export function LeaderboardTable({
    meta,
    entries,
}: LeaderboardTableProps): ReactNode {
    if (entries.length === 0) {
        return (
            <p className="py-6 text-center text-muted text-sm">
                Aucune donnée pour ce classement.
            </p>
        );
    }
    return (
        <ol className="divide-y divide-subtle">
            {entries.map((entry) => (
                <li
                    key={entry.userId}
                    className={cn(
                        "flex items-center gap-3 px-4 py-3",
                        entry.rank <= 3 && "bg-warning-light/40",
                    )}
                >
                    <span className="w-8 shrink-0 text-center font-bold text-muted text-sm">
                        <span aria-hidden="true">
                            {RANK_BADGES[entry.rank] ?? `#${entry.rank}`}
                        </span>
                        <span className="sr-only">Rang {entry.rank}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                        <UserAvatar
                            name={entry.name}
                            image={entry.image}
                            size={28}
                        />
                    </span>
                    <span className="min-w-0 max-w-[50%] text-right">
                        <span className="whitespace-nowrap font-semibold text-sm text-text">
                            {entry.value} {meta.valueLabel}
                        </span>
                        {entry.detail && (
                            <span className="mt-0.5 block break-words text-muted text-xs">
                                {entry.detail}
                            </span>
                        )}
                    </span>
                </li>
            ))}
        </ol>
    );
}
