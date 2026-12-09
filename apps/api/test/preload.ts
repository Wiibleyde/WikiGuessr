import { beforeEach, mock } from "bun:test";
import type { WikiPage } from "@wikiguessr/shared/wiki";
import { coopGuessRateLimiter, guessRateLimiter } from "#api/http/rate-limit";

export const COOP_FIXTURE_PAGE: WikiPage = {
    title: "Mont Blanc",
    url: "https://fr.wikipedia.org/wiki/Mont_Blanc",
    images: [],
    sections: [
        {
            title: "Mont Blanc",
            content:
                "Le mont Blanc est le point culminant de la chaîne des Alpes.",
        },
    ],
};

// No suite reaches Wikipedia: every page they need is a fixture.
mock.module("#api/services/wiki", () => ({
    WIKI_USER_AGENT: "WikiGuessr-tests",
    fetchRandomWikiPage: async (): Promise<WikiPage> => COOP_FIXTURE_PAGE,
}));

// Every suite runs in one process: a bucket emptied by one test must not fail the next.
beforeEach(() => {
    guessRateLimiter.reset();
    coopGuessRateLimiter.reset();
});
