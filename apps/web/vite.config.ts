import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

const apiOrigin = process.env.API_INTERNAL_URL ?? "http://localhost:3001";

export default defineConfig({
    server: {
        port: 3000,
        strictPort: true,
    },
    resolve: {
        tsconfigPaths: true,
    },
    plugins: [
        tailwindcss(),
        tanstackStart(),
        viteReact(),
        nitro({
            preset: "bun",
            // Traced alone, tslib loses the es6 entry Bun resolves to and the server dies on boot.
            noExternals: ["tslib"],
            // Nitro's dev middleware runs ahead of Vite's, so the proxy lives here: in Vite's
            // server.proxy /api/* would be rendered as a page. Dev only; Caddy routes it in prod.
            devProxy: {
                "/api/**": { target: apiOrigin, ws: true },
            },
        }),
    ],
});
