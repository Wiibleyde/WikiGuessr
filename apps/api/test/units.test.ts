import { describe, expect, test } from "bun:test";
import { clientAddress, RateLimiter } from "#api/http/rate-limit";
import { dayKeyToDate, gameDayKey, shiftDayKey } from "#api/services/game-day";
import {
    filterGenericImages,
    parseWikiSections,
} from "#api/services/wiki-parser";

describe("RateLimiter", () => {
    test("allows a burst of `capacity`, then refills over time", () => {
        const limiter = new RateLimiter({ capacity: 3, refillPerSecond: 1 });
        const t0 = 1_000_000;
        expect([0, 0, 0].map(() => limiter.take("ip", t0))).toEqual([0, 0, 0]);
        expect(limiter.take("ip", t0)).toBe(1000);
        expect(limiter.take("other", t0)).toBe(0);
        expect(limiter.take("ip", t0 + 500)).toBe(500);
        expect(limiter.take("ip", t0 + 1000)).toBe(0);
    });

    test("never refills past its capacity", () => {
        const limiter = new RateLimiter({ capacity: 2, refillPerSecond: 1 });
        limiter.take("ip", 0);
        const later = 3_600_000;
        expect([0, 0, 0].map(() => limiter.take("ip", later))).toEqual([
            0, 0, 1000,
        ]);
    });
});

describe("clientAddress", () => {
    const request = (forwarded?: string) =>
        new Request("http://localhost/", {
            headers:
                forwarded === undefined ? {} : { "x-forwarded-for": forwarded },
        });
    const server = { requestIP: () => ({ address: "127.0.0.1" }) };

    test("trusts the right-most X-Forwarded-For entry, the one Caddy writes", () => {
        expect(clientAddress(request("1.1.1.1, 2.2.2.2"), server)).toBe(
            "2.2.2.2",
        );
        expect(clientAddress(request("2.2.2.2"), null)).toBe("2.2.2.2");
    });

    test("falls back to the socket address", () => {
        expect(clientAddress(request(), server)).toBe("127.0.0.1");
        expect(clientAddress(request(), null)).toBe("unknown");
    });
});

describe("game days", () => {
    test("follow the game timezone across midnight and DST", () => {
        expect(
            gameDayKey(new Date("2026-03-01T22:59:00Z"), "Europe/Paris"),
        ).toBe("2026-03-01");
        expect(
            gameDayKey(new Date("2026-03-01T23:00:00Z"), "Europe/Paris"),
        ).toBe("2026-03-02");
        // Summer time: midnight in Paris is 22:00 UTC.
        expect(
            gameDayKey(new Date("2026-07-01T22:00:00Z"), "Europe/Paris"),
        ).toBe("2026-07-02");
    });

    test("map to UTC midnights and shift across months", () => {
        expect(dayKeyToDate("2026-03-01").toISOString()).toBe(
            "2026-03-01T00:00:00.000Z",
        );
        expect(shiftDayKey("2026-03-01", -1)).toBe("2026-02-28");
        expect(shiftDayKey("2026-12-31", 1)).toBe("2027-01-01");
    });
});

describe("wiki parser", () => {
    test("keeps raster photos and drops icons, logos and vector art", () => {
        expect(
            filterGenericImages([
                "https://upload.wikimedia.org/a/Tour_Eiffel.jpg",
                "https://upload.wikimedia.org/a/Paris.PNG",
                "https://upload.wikimedia.org/a/Commons-logo.png",
                "https://upload.wikimedia.org/a/Flag_of_France.jpg",
                "https://upload.wikimedia.org/a/Carte.svg",
                "https://upload.wikimedia.org/a/Discours.ogg",
                "https://upload.wikimedia.org/b/b9/Scott_Garrett_official_congressional_photo.jpg?utm_source=fr.wikipedia.org&utm_campaign=imageinfo&utm_content=original",
                "https://upload.wikimedia.org/7/73/Blue_pencil.svg?utm_source=fr.wikipedia.org",
            ]),
        ).toEqual([
            "https://upload.wikimedia.org/a/Tour_Eiffel.jpg",
            "https://upload.wikimedia.org/a/Paris.PNG",
            "https://upload.wikimedia.org/b/b9/Scott_Garrett_official_congressional_photo.jpg?utm_source=fr.wikipedia.org&utm_campaign=imageinfo&utm_content=original",
        ]);
    });

    test("keeps the intro and the first meaningful section, two paragraphs each", () => {
        const content = [
            "Premier paragraphe.\n\nDeuxième paragraphe.\n\nTroisième paragraphe.",
            "== Notes et références ==",
            "Une référence quelconque assez longue pour compter.",
            "== Histoire ==",
            "=== Origines ===",
            "Le monument fut construit en deux ans par des centaines d'ouvriers.",
            "== Architecture ==",
            "Une structure en fer puddlé, assemblée par rivetage à chaud.",
        ].join("\n");
        expect(parseWikiSections(content, "Tour Eiffel")).toEqual([
            {
                title: "Tour Eiffel",
                content: "Premier paragraphe.\n\nDeuxième paragraphe.",
            },
            {
                title: "Histoire",
                content:
                    "Le monument fut construit en deux ans par des centaines d'ouvriers.",
            },
        ]);
    });
});
