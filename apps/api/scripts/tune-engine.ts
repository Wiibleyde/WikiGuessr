// Dev tool: runs guesses against real French Wikipedia articles and prints what
// the engine answers, to tune the thresholds in src/game/engine.ts.
//
//   bun scripts/tune-engine.ts [--embeddings <path>] [--article <title> --guess a,b,c]…
//   bun scripts/tune-engine.ts --random 5      vocabulary coverage of random articles
//   --full                                     whole articles instead of the game's excerpt
//
// Without arguments, runs a built-in set of articles and guesses.

import { resolve } from "node:path";
import { parseArgs } from "node:util";
import type { WikiSection } from "@wikiguessr/shared/wiki";
import { loadEmbeddings } from "../src/game/embeddings";
import {
    allPositions,
    buildGameIndex,
    evaluateGuess,
    type GameIndex,
    initEngine,
} from "../src/game/engine";

const DEFAULT_CASES: Record<string, string> = {
    Cheval: "chevaux,jument,poney,equitation,ane,vache,galop,cavalier,mer,voiture,chevals,equide,elevage,sabot,courir,la,trot,domestiqué",
    "Tour Eiffel":
        "tour,tours,monument,paris,gustave,eiffle,fer,acier,metal,construit,construction,touriste,hauteur,exposition,mur,pyramide,batiment,bateau",
    Volcan: "volcans,lave,eruption,eruptions,magma,montagne,feu,cratere,seisme,ocean,mer,chanter,explosif,explosive,cendres,volcanique,roche,pierre",
    Chocolat:
        "chocolats,cacao,sucre,bonbon,gateau,cafe,lait,amer,mexique,aztèques,fondre,boisson,voiture,feve,chocolatier,cacaoyer,vanille,douceur",
    "Napoléon Ier":
        "napoleon,empereur,roi,reine,bonaparte,guerre,bataille,corse,france,empire,revolution,general,mourir,mort,né,exil,josephine,waterloo",
};

const { values } = parseArgs({
    options: {
        embeddings: { type: "string" },
        article: { type: "string", multiple: true },
        guess: { type: "string", multiple: true },
        random: { type: "string" },
        full: { type: "boolean" },
    },
});

const embeddingsPath = resolve(
    import.meta.dir,
    "..",
    values.embeddings ??
        process.env.EMBEDDINGS_PATH ??
        "data/fr-embeddings.bin",
);
await initEngine(embeddingsPath);

async function fetchArticle(
    params: Record<string, string>,
): Promise<{ title: string; extract: string }> {
    const url = new URL("https://fr.wikipedia.org/w/api.php");
    for (const [k, v] of Object.entries({
        action: "query",
        prop: "extracts",
        explaintext: "1",
        redirects: "1",
        format: "json",
        formatversion: "2",
        ...params,
    })) {
        url.searchParams.set(k, v);
    }
    for (let attempt = 0; ; attempt++) {
        const res = await fetch(url, {
            headers: {
                "User-Agent":
                    "WikiGuessr-tuning/1.0 (engine threshold tuning; low volume)",
            },
        });
        if (res.status === 429 || !res.ok) {
            if (attempt >= 4) throw new Error(`HTTP ${res.status} for ${url}`);
            await Bun.sleep(5_000 * (attempt + 1));
            continue;
        }
        const json = (await res.json()) as {
            query?: { pages?: { title: string; extract?: string }[] };
        };
        const page = json.query?.pages?.[0];
        if (!page?.extract) throw new Error(`no extract for ${url}`);
        await Bun.sleep(1_000);
        return { title: page.title, extract: page.extract };
    }
}

/** Like the game: two paragraphs (~500 chars) of the lead and of one section. */
function clip(text: string): string {
    const kept: string[] = [];
    let length = 0;
    for (const paragraph of text.split(/\n\n+/)) {
        if (!paragraph.trim()) continue;
        kept.push(paragraph.trim());
        length += paragraph.length;
        if (length >= 500 || kept.length >= 2) break;
    }
    return kept.join("\n\n");
}

/** "== Heading ==" splits sections; the lead keeps the article title. */
function toSections(extract: string, full: boolean): WikiSection[] {
    const sections: WikiSection[] = [];
    let title = "";
    let content: string[] = [];
    for (const line of extract.split("\n")) {
        const heading = /^==+\s*(.+?)\s*==+$/.exec(line);
        if (heading?.[1]) {
            sections.push({ title, content: content.join("\n").trim() });
            title = heading[1];
            content = [];
        } else {
            content.push(line);
        }
    }
    sections.push({ title, content: content.join("\n").trim() });
    const kept = sections.filter((s, i) => i === 0 || s.content.length > 20);
    if (full) return kept;
    return kept.slice(0, 2).map((s) => ({ ...s, content: clip(s.content) }));
}

function build(title: string, extract: string): GameIndex {
    return buildGameIndex({
        title,
        sections: toSections(extract, values.full === true),
        images: [],
        date: "2026-01-01",
    });
}

function time(fn: () => void, runs: number): number {
    const started = performance.now();
    for (let i = 0; i < runs; i++) fn();
    return (performance.now() - started) / runs;
}

if (values.random) {
    const emb = await loadEmbeddings(embeddingsPath);
    const cutoffs = [50_000, 100_000, 150_000, 200_000, 250_000, 300_000];
    const covered = cutoffs.map(() => 0);
    let total = 0;
    for (let i = 0; i < Number(values.random); i++) {
        const { title, extract } = await fetchArticle({
            generator: "random",
            grnnamespace: "0",
            grnlimit: "1",
        });
        const index = build(title, extract);
        let words = 0;
        for (const word of index.entries.keys()) {
            if (word.length < 3 || /^[0-9]+$/.test(word)) continue;
            words++;
            const rank = emb.rank(word) ?? Number.POSITIVE_INFINITY;
            cutoffs.forEach((cutoff, c) => {
                if (rank < cutoff) covered[c] = (covered[c] ?? 0) + 1;
            });
        }
        total += words;
        console.log(`${title}: ${words} distinct words`);
    }
    cutoffs.forEach((cutoff, c) => {
        const pct = (((covered[c] ?? 0) / total) * 100).toFixed(1);
        console.log(`vocab ${cutoff}: ${pct}% of article words`);
    });
    process.exit(0);
}

const cases: [string, string][] = values.article
    ? values.article.map((a, i) => [a, values.guess?.[i] ?? ""])
    : Object.entries(DEFAULT_CASES);

for (const [requested, guessList] of cases) {
    const { title, extract } = await fetchArticle({ titles: requested });
    const index = build(title, extract);
    const displays = new Map<string, string>();
    for (const p of allPositions(index.article)) {
        displays.set(`${p.section}:${p.part}:${p.wordIndex}`, p.display);
    }
    const words = index.article.maskedArticle.totalWords;
    const buildMs = time(() => build(title, extract), 20);
    const guesses = guessList.split(",").filter(Boolean);
    const guessMs = time(() => {
        for (const g of guesses) evaluateGuess(index, g);
    }, 20);
    console.log(
        `\n## ${title}: ${words} words, ${index.entries.size} distinct, build ${buildMs.toFixed(2)} ms, ${(guessMs / Math.max(1, guesses.length)).toFixed(3)} ms/guess`,
    );
    console.log("guess          known match       temp occ  nearby");
    for (const guess of guesses) {
        const r = evaluateGuess(index, guess);
        const nearby = r.nearby
            .slice(0, 6)
            .map((g) => {
                const s = g.slots[0];
                const display = s
                    ? displays.get(`${s.section}:${s.part}:${s.wordIndex}`)
                    : "?";
                return `${display}(${g.score.toFixed(2)}×${g.slots.length})`;
            })
            .join(" ");
        const revealed = [
            ...new Set(r.positions.map((p) => p.display.toLowerCase())),
        ]
            .slice(0, 4)
            .join("/");
        console.log(
            [
                guess.padEnd(14),
                String(r.known).padEnd(5),
                `${r.match ?? "-"}${revealed ? `:${revealed}` : ""}`
                    .padEnd(11)
                    .slice(0, 30),
                String(r.temperature ?? "-").padStart(4),
                String(r.occurrences).padStart(3),
                ` ${nearby}${r.nearby.length > 6 ? ` +${r.nearby.length - 6}` : ""}`,
            ].join(" "),
        );
    }
}
