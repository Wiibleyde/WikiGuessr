import type { ComponentProps } from "react";

type HeadMeta = ComponentProps<"meta">;

export const APP_NAME = "Wiki Guessr";

export const DEFAULT_DESCRIPTION =
    "Un jeu où vous devez deviner la page Wikipédia en donnant des mots !";

export function pageTitle(title?: string): string {
    return title ? `${title} — ${APP_NAME}` : APP_NAME;
}

export function seo(options: {
    title?: string;
    description?: string;
    noindex?: boolean;
}): HeadMeta[] {
    const title = pageTitle(options.title);
    const description = options.description ?? DEFAULT_DESCRIPTION;
    const meta: HeadMeta[] = [
        { title },
        { property: "og:title", content: title },
        { name: "description", content: description },
        { property: "og:description", content: description },
    ];
    if (options.noindex) meta.push({ name: "robots", content: "noindex" });
    return meta;
}
