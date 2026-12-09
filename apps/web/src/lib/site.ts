const DEFAULT_SITE_URL = "https://wikiguessr.wiibleyde.dev";

/** Public origin for absolute URLs (sitemap, robots), without a trailing slash. */
export function siteUrl(): string {
    return (process.env.SITE_URL ?? DEFAULT_SITE_URL).replace(/\/+$/, "");
}
