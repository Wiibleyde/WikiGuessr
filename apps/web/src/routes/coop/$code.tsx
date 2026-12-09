import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { COOP_CODE_REGEX } from "@wikiguessr/shared/constants";
import type { ReactNode } from "react";
import { Lobby } from "@/components/coop/Lobby";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/coop/$code")({
    beforeLoad: ({ params }) => {
        const code = params.code.toUpperCase();
        if (code !== params.code)
            throw redirect({ to: "/coop/$code", params: { code } });
        if (!COOP_CODE_REGEX.test(code)) throw notFound();
    },
    head: ({ params }) => ({
        meta: seo({ title: `Lobby ${params.code}`, noindex: true }),
    }),
    component: LobbyPage,
});

function LobbyPage(): ReactNode {
    const { code } = Route.useParams();
    // Keyed: another lobby is a fresh session, socket and state.
    return <Lobby key={code} code={code} />;
}
