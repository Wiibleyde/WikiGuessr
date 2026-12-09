import { createFileRoute } from "@tanstack/react-router";
import { SingleMode } from "@/components/game/SingleMode";
import { gameQueryOptions } from "@/lib/queries";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/")({
    // Prefetched so the article ships with the HTML; the player's progress (localStorage) is
    // applied after hydration, behind the loader, so the page never flashes a blank article.
    loader: ({ context }) =>
        context.queryClient.prefetchQuery(gameQueryOptions),
    head: () => ({ meta: seo({}) }),
    component: SingleMode,
});
