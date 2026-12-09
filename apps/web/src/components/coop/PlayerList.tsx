import type { CoopPlayerInfo } from "@wikiguessr/shared/coop";
import { Crown } from "lucide-react";
import type { ReactNode } from "react";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { cn } from "@/lib/cn";

interface PlayerListProps {
    players: CoopPlayerInfo[];
    meId: number;
    variant?: "rows" | "chips";
}

export function PlayerList({
    players,
    meId,
    variant = "rows",
}: PlayerListProps): ReactNode {
    if (variant === "chips") {
        return (
            <ul
                aria-label="Joueurs"
                className="flex flex-wrap items-center gap-2"
            >
                {players.map((player) => (
                    <li
                        key={player.id}
                        className={cn(
                            "flex h-9 items-center gap-1.5 rounded-full border bg-surface py-1 pr-3 pl-1.5",
                            player.id === meId
                                ? "border-primary/40"
                                : "border-border",
                        )}
                    >
                        <UserAvatar
                            name={player.displayName}
                            image={null}
                            size={22}
                        />
                        {player.isLeader && (
                            <Crown
                                aria-label="Hôte"
                                className="size-3.5 shrink-0 text-warning"
                            />
                        )}
                        <span
                            className="text-muted text-xs tabular-nums"
                            title="Essais"
                        >
                            {player.guessCount}
                        </span>
                    </li>
                ))}
            </ul>
        );
    }
    return (
        <ul className="divide-y divide-subtle">
            {players.map((player) => (
                <li
                    key={player.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                >
                    <span className="flex min-w-0 items-center gap-2">
                        <UserAvatar
                            name={player.displayName}
                            image={null}
                            size={28}
                        />
                        {player.id === meId && (
                            <span className="text-muted text-xs">(vous)</span>
                        )}
                    </span>
                    {player.isLeader && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-warning/30 bg-warning-light px-2.5 py-0.5 font-semibold text-warning-text text-xs">
                            <Crown aria-hidden="true" className="size-3" />
                            Hôte
                        </span>
                    )}
                </li>
            ))}
        </ul>
    );
}
