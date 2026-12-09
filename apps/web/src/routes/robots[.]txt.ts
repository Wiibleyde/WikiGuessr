import { createFileRoute } from "@tanstack/react-router";
import { siteUrl } from "@/lib/site";

export const Route = createFileRoute("/robots.txt")({
    server: {
        handlers: {
            GET: () =>
                new Response(
                    `User-agent: *\nAllow: /\nDisallow: /api\nDisallow: /profile\n\nSitemap: ${siteUrl()}/sitemap.xml\n`,
                    {
                        headers: {
                            "content-type": "text/plain; charset=utf-8",
                            "cache-control": "public, max-age=3600",
                        },
                    },
                ),
        },
    },
});
