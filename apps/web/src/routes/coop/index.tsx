import { createFileRoute } from "@tanstack/react-router";
import { CoopHome } from "@/components/coop/CoopHome";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/coop/")({
    head: () => ({
        meta: seo({
            title: "Co-op",
            description:
                "Jouez à plusieurs pour deviner l'article Wikipédia du jour !",
        }),
    }),
    component: CoopHome,
});
