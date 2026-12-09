import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { NotFound } from "@/components/layout/NotFound";
import { RouteError } from "@/components/layout/RouteError";
import { Loader } from "@/components/ui/Loader";
import { routeTree } from "@/routeTree.gen";

function RoutePending() {
    return <Loader message="Chargement…" />;
}

function createAppRouter() {
    // One QueryClient per router, never at module scope: Start builds a router per SSR request,
    // and a shared client would serve one visitor's data (session, profile) to another.
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                staleTime: 60_000,
                retry: 1,
                refetchOnWindowFocus: false,
            },
        },
    });
    const router = createRouter({
        routeTree,
        context: { queryClient },
        defaultPreload: "intent",
        defaultPreloadStaleTime: 0,
        defaultPendingMs: 300,
        defaultPendingMinMs: 300,
        defaultPendingComponent: RoutePending,
        defaultErrorComponent: RouteError,
        defaultNotFoundComponent: NotFound,
        scrollRestoration: true,
    });
    setupRouterSsrQueryIntegration({ router, queryClient });
    return router;
}

export type AppRouter = ReturnType<typeof createAppRouter>;

export function getRouter(): AppRouter {
    return createAppRouter();
}

declare module "@tanstack/react-router" {
    interface Register {
        router: AppRouter;
    }
}
