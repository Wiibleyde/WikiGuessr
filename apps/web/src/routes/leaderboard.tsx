import { createFileRoute } from "@tanstack/react-router";
import type { LeaderboardCategoryId } from "@wikiguessr/shared/leaderboard";
import type { ReactNode } from "react";
import { LeaderboardCategory } from "@/components/leaderboard/LeaderboardCategory";
import { PageLayout } from "@/components/ui/PageLayout";
import { leaderboardCategoryQueryOptions } from "@/lib/queries";
import { seo } from "@/lib/seo";

const CATEGORY_IDS: LeaderboardCategoryId[] = [
    "daily",
    "win-streak",
    "best-guess",
    "most-wins",
];

export const Route = createFileRoute("/leaderboard")({
    loader: ({ context }) =>
        Promise.all(
            CATEGORY_IDS.map((id) =>
                context.queryClient.prefetchQuery(
                    leaderboardCategoryQueryOptions(id, 1),
                ),
            ),
        ),
    head: () => ({
        meta: seo({
            title: "Classement",
            description:
                "Les meilleurs joueurs de WikiGuessr : victoires, séries et meilleurs scores.",
        }),
    }),
    component: LeaderboardPage,
});

function LeaderboardPage(): ReactNode {
    return (
        <PageLayout
            icon="🏅"
            title="Classement"
            subtitle="Les meilleurs joueurs de WikiGuessr"
        >
            {CATEGORY_IDS.map((id) => (
                <LeaderboardCategory key={id} categoryId={id} />
            ))}
        </PageLayout>
    );
}
