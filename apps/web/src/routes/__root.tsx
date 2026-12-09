import type { QueryClient } from "@tanstack/react-query";
import {
    createRootRouteWithContext,
    HeadContent,
    isNotFound,
    Outlet,
    ScriptOnce,
    Scripts,
} from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { Footer } from "@/components/layout/Footer";
import { LoginProvider } from "@/components/layout/LoginContext";
import { Navbar } from "@/components/layout/Navbar";
import { NotFound } from "@/components/layout/NotFound";
import { RouteError } from "@/components/layout/RouteError";
import { sessionQueryOptions } from "@/lib/queries";
import { APP_NAME, DEFAULT_DESCRIPTION, seo } from "@/lib/seo";
import {
    getThemePreference,
    THEME_COLORS,
    THEME_SCRIPT,
    type ThemePreference,
} from "@/lib/theme";
import appCss from "@/styles/app.css?url";

export interface RouterContext {
    queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
    beforeLoad: (): { themePreference: ThemePreference } => ({
        themePreference: getThemePreference(),
    }),
    // The navbar renders the signed-in user from the first byte: no "Connexion" flash.
    loader: ({ context }) =>
        context.queryClient.ensureQueryData(sessionQueryOptions),
    head: ({ matches }) => ({
        meta: [
            { charSet: "utf-8" },
            {
                name: "viewport",
                content:
                    "width=device-width, initial-scale=1, viewport-fit=cover",
            },
            ...seo({
                // Only the root matched: the URL leads nowhere.
                title:
                    matches.length <= 1 ||
                    matches.some(
                        (match) =>
                            match.status === "notFound" ||
                            isNotFound(match.error),
                    )
                        ? "Page introuvable"
                        : undefined,
                description: DEFAULT_DESCRIPTION,
            }),
            {
                name: "keywords",
                content:
                    "wiki guessr, wikiguessr, jeu, wikipedia, deviner, mots, indices, challenge, culture générale, coop",
            },
            { name: "author", content: "Nathan Bonnell, Mathéo Lang" },
            { name: "creator", content: "Nathan Bonnell et Mathéo Lang" },
            { name: "category", content: "game" },
            { property: "og:site_name", content: APP_NAME },
            { property: "og:locale", content: "fr_FR" },
            { property: "og:type", content: "website" },
            { property: "og:image", content: "/logo-wikiguessr.png" },
        ],
        links: [
            { rel: "stylesheet", href: appCss },
            { rel: "icon", href: "/favicon.ico", sizes: "any" },
            {
                rel: "icon",
                href: "/logo-wikiguessr.svg",
                type: "image/svg+xml",
            },
            { rel: "apple-touch-icon", href: "/logo-wikiguessr.png" },
            // Home-screen install: the only way iOS lets a site send push notifications.
            { rel: "manifest", href: "/manifest.webmanifest" },
            { rel: "author", href: "https://nathan.bonnell.fr" },
            { rel: "author", href: "https://matheolang.fr" },
        ],
    }),
    shellComponent: RootDocument,
    component: RootLayout,
    notFoundComponent: NotFound,
    errorComponent: RouteError,
});

function RootDocument({ children }: { children: ReactNode }): ReactNode {
    const themePreference = Route.useRouteContext({
        select: (context) => context.themePreference,
    });
    // Frozen at the first render: afterwards the toggle owns these attributes.
    const [initial] = useState(themePreference);
    return (
        <html
            lang="fr"
            data-theme={initial}
            className={initial === "dark" ? "dark" : undefined}
            suppressHydrationWarning
        >
            <head>
                <ScriptOnce>{THEME_SCRIPT}</ScriptOnce>
                <HeadContent />
                <meta
                    name="theme-color"
                    media="(prefers-color-scheme: light)"
                    content={
                        THEME_COLORS[initial === "system" ? "light" : initial]
                    }
                />
                <meta
                    name="theme-color"
                    media="(prefers-color-scheme: dark)"
                    content={
                        THEME_COLORS[initial === "system" ? "dark" : initial]
                    }
                />
            </head>
            <body className="flex min-h-dvh flex-col antialiased">
                {children}
                <Scripts />
            </body>
        </html>
    );
}

function RootLayout(): ReactNode {
    return (
        <LoginProvider>
            <a
                href="#main-content"
                className="fixed top-2 left-1/2 z-[100] -translate-x-1/2 -translate-y-[200%] rounded-lg bg-primary px-6 py-3 font-semibold text-sm text-white shadow-lg transition-transform focus:translate-y-0"
            >
                Aller au contenu principal
            </a>
            <Navbar />
            <main
                id="main-content"
                tabIndex={-1}
                className="flex flex-1 flex-col outline-none"
            >
                <Outlet />
            </main>
            <Footer />
        </LoginProvider>
    );
}
