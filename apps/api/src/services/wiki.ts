import type { WikiPage } from "@wikiguessr/shared/wiki";
import { errorFields, log } from "#api/http/logger";
import {
    filterGenericImages,
    parseWikiSections,
} from "#api/services/wiki-parser";

const WIKI_API = "https://fr.wikipedia.org/w/api.php";

// Wikimedia answers 403 to clients without a descriptive User-Agent.
export const WIKI_USER_AGENT =
    "WikiGuessr/2.0 (https://wikiguessr.wiibleyde.dev)";

const REQUEST_TIMEOUT_MS = 10_000;

// The image info query takes at most 50 titles.
const MAX_IMAGE_TITLES = 50;

interface RandomPageResponse {
    query?: { random?: { title: string }[] };
}

interface PageData {
    extract?: string;
    fullurl?: string;
    images?: { title: string }[];
}

interface ArticleApiResponse {
    query?: { pages?: Record<string, PageData> };
}

interface ImageApiResponse {
    query?: { pages?: Record<string, { imageinfo?: { url?: string }[] }> };
}

async function wikiQuery<T>(params: Record<string, string>): Promise<T> {
    const url = `${WIKI_API}?${new URLSearchParams({ action: "query", format: "json", ...params })}`;
    const response = await fetch(url, {
        headers: { "user-agent": WIKI_USER_AGENT },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
        throw new Error(`Wikipedia answered HTTP ${response.status}`);
    }
    return (await response.json()) as T;
}

async function fetchRandomTitle(): Promise<string | undefined> {
    const data = await wikiQuery<RandomPageResponse>({
        list: "random",
        rnnamespace: "0",
        rnlimit: "1",
    });
    return data.query?.random?.[0]?.title;
}

async function fetchPageData(title: string): Promise<PageData | undefined> {
    const data = await wikiQuery<ArticleApiResponse>({
        titles: title,
        prop: "extracts|images|info",
        inprop: "url",
        explaintext: "true",
        imlimit: "500",
    });
    const pages = data.query?.pages;
    return pages ? Object.values(pages)[0] : undefined;
}

async function fetchImageUrls(imageTitles: string[]): Promise<string[]> {
    if (imageTitles.length === 0) return [];
    const data = await wikiQuery<ImageApiResponse>({
        titles: imageTitles.slice(0, MAX_IMAGE_TITLES).join("|"),
        prop: "imageinfo",
        iiprop: "url",
    });
    return Object.values(data.query?.pages ?? {})
        .map((page) => page.imageinfo?.[0]?.url)
        .filter((url): url is string => url !== undefined);
}

// Short articles only cost a retry; repeated network failures mean Wikipedia is down, and a
// player waiting on the daily page should get an error rather than minutes of retries.
const MAX_CONSECUTIVE_FAILURES = 3;

/** A random fr.wikipedia article with at least `minContentLength` characters of text. */
export async function fetchRandomWikiPage(
    minContentLength = 1500,
    maxAttempts = 25,
): Promise<WikiPage> {
    let failures = 0;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            const title = await fetchRandomTitle();
            failures = 0;
            if (!title) continue;
            const page = await fetchPageData(title);
            const content = page?.extract ?? "";
            if (!page || content.length < minContentLength) continue;
            const imageUrls = await fetchImageUrls(
                page.images?.map((image) => image.title) ?? [],
            );
            return {
                title,
                url:
                    page.fullurl ??
                    `https://fr.wikipedia.org/wiki/${encodeURIComponent(title)}`,
                images: filterGenericImages(imageUrls),
                sections: parseWikiSections(content, title),
            };
        } catch (error) {
            failures++;
            log("warn", "wikipedia fetch failed", {
                attempt,
                maxAttempts,
                ...errorFields(error),
            });
            if (failures >= MAX_CONSECUTIVE_FAILURES) break;
        }
    }
    throw new Error(
        `No article of ${minContentLength}+ characters after ${maxAttempts} attempts`,
    );
}
