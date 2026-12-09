import { createFileRoute } from "@tanstack/react-router";
import { siteUrl } from "@/lib/site";

const PAGES = [
    { path: "/", priority: "1.0", changefreq: "daily" },
    { path: "/coop", priority: "0.9", changefreq: "weekly" },
    { path: "/leaderboard", priority: "0.8", changefreq: "daily" },
    { path: "/historic", priority: "0.7", changefreq: "daily" },
    { path: "/mentions-legales", priority: "0.3", changefreq: "yearly" },
] as const;

export const Route = createFileRoute("/sitemap.xml")({
    server: {
        handlers: {
            GET: () => {
                const base = siteUrl();
                const lastmod = new Date().toISOString().slice(0, 10);
                const urls = PAGES.map(
                    (page) =>
                        `<url><loc>${base}${page.path}</loc><lastmod>${lastmod}</lastmod><changefreq>${page.changefreq}</changefreq><priority>${page.priority}</priority></url>`,
                ).join("");
                return new Response(
                    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
                    {
                        headers: {
                            "content-type": "application/xml; charset=utf-8",
                            "cache-control": "public, max-age=3600",
                        },
                    },
                );
            },
        },
    },
});
