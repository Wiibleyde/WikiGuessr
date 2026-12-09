import type { WikiSection } from "@wikiguessr/shared/wiki";

const IGNORED_SECTIONS = [
    "notes et références",
    "voir aussi",
    "bibliographie",
    "liens externes",
    "articles connexes",
    "sources",
    "références",
    "notes",
    "annexes",
    "lien externe",
    "portail",
];

const GENERIC_IMAGE_PATTERNS = [
    /icon/i,
    /logo/i,
    /arrow/i,
    /pencil/i,
    /flag/i,
    /symbol/i,
    /pictogram/i,
    /disambig/i,
    /info_simple/i,
    /circle-icons/i,
    /wikinews/i,
    /wikiquote/i,
    /wikisource/i,
    /wiktionary/i,
    /commons-logo/i,
    /question_book/i,
    /ambox/i,
    /merge/i,
    /split/i,
    /check/i,
    /cross/i,
    /x_mark/i,
    /green_check/i,
    /red_x/i,
    /gnu/i,
    /creative_commons/i,
    /cc-/i,
    /fair_use/i,
    /pd-icon/i,
    /copyrighted/i,
    /magnify/i,
    /folder/i,
    /portal/i,
    /commons_to_/i,
    /move_to_commons/i,
    /captain_sports/i,
    /football_shoe/i,
    /soccer/i,
    /soccerball/i,
    /red_card/i,
    /yellow_card/i,
    /sub_off/i,
    /sub_on/i,
    /card\.svg/i,
    /ball.*\.svg/i,
    /go-next/i,
    /go-previous/i,
    /righthand/i,
    /lefthand/i,
];

// Hints are re-encoded by sharp: vector art, audio, video and documents never make one.
const RASTER_IMAGE = /\.(jpe?g|png|gif|webp|tiff?)$/i;

export function limitParagraphs(
    text: string,
    maxChars = 500,
    maxParagraphs = 2,
): string {
    const result: string[] = [];
    let totalLength = 0;
    for (const paragraph of text.split(/\n\n+/)) {
        const trimmed = paragraph.trim();
        if (!trimmed) continue;
        result.push(trimmed);
        totalLength += trimmed.length;
        if (totalLength >= maxChars || result.length >= maxParagraphs) break;
    }
    return result.join("\n\n");
}

// Wikimedia appends tracking queries (`?utm_source=…`) to image URLs: test the path's file name.
function fileNameOf(url: string): string {
    try {
        const last = new URL(url).pathname.split("/").pop() ?? "";
        return decodeURIComponent(last).toLowerCase();
    } catch {
        return "";
    }
}

export function filterGenericImages(imageUrls: string[]): string[] {
    return imageUrls.filter((url) => {
        const fileName = fileNameOf(url);
        return (
            RASTER_IMAGE.test(fileName) &&
            !GENERIC_IMAGE_PATTERNS.some((pattern) => pattern.test(fileName))
        );
    });
}

/** The intro, then at most one more meaningful section, each cut to two paragraphs. */
export function parseWikiSections(
    content: string,
    title: string,
): WikiSection[] {
    const parts = content.split(/^==\s*([^=]+?)\s*==\s*$/gm);
    const sections: WikiSection[] = [];

    const intro = parts[0]?.trim() ?? "";
    if (intro) sections.push({ title, content: limitParagraphs(intro) });

    for (let i = 1; i < parts.length - 1 && sections.length < 2; i += 2) {
        const sectionTitle = parts[i]?.trim() ?? "";
        const body = (parts[i + 1] ?? "").replace(/^=+[^=]+=+$/gm, "").trim();
        const lowered = sectionTitle.toLowerCase();
        if (IGNORED_SECTIONS.some((ignored) => lowered.includes(ignored))) {
            continue;
        }
        if (body.replace(/\s/g, "").length < 20) continue;
        sections.push({ title: sectionTitle, content: limitParagraphs(body) });
    }

    return sections.length > 0
        ? sections
        : [{ title, content: content.trim() }];
}
