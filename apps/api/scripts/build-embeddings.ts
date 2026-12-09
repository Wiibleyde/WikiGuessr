// Builds the semantic word vectors used by the guess engine.
//
//   bun run --filter @wikiguessr/api embeddings [--out <path>] [--words <n>] [--source <url>]
//
// Streams fastText's French Common Crawl vectors (frequency-ordered text, 2M
// tokens × 300 dims, 1.29 GB gzipped) and stops downloading once `--words`
// distinct normalized words are collected: the head of the file is all we
// need, the tail is rare forms and noise. Every token goes through the game's
// `normalizeWord`; only `[a-z0-9]+` results are kept and the most frequent
// surface form wins ("Paris" and "paris" → "paris"). Output: see
// src/game/embeddings.ts (int8, ~300 bytes per word).

import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { normalizeWord } from "@wikiguessr/shared/normalize";
import { EmbeddingsBuilder } from "../src/game/embeddings";

const DEFAULT_SOURCE =
    "https://dl.fbaipublicfiles.com/fasttext/vectors-crawl/cc.fr.300.vec.gz";
const DEFAULT_WORDS = 200_000;
const WORD_REGEX = /^[a-z0-9]+$/;

const { values } = parseArgs({
    options: {
        out: { type: "string" },
        words: { type: "string" },
        source: { type: "string" },
    },
});

const apiRoot = resolve(import.meta.dir, "..");
const out = resolve(
    apiRoot,
    values.out ?? process.env.EMBEDDINGS_PATH ?? "data/fr-embeddings.bin",
);
const target = Number(values.words ?? DEFAULT_WORDS);
if (!Number.isInteger(target) || target <= 0) {
    throw new Error(`--words must be a positive integer, got ${values.words}`);
}
const source = values.source ?? DEFAULT_SOURCE;

const started = performance.now();
console.log(`Fetching ${source}, keeping ${target} words`);
const response = await fetch(source);
if (!response.ok || !response.body) {
    throw new Error(`download failed: HTTP ${response.status}`);
}

let downloaded = 0;
const counted = response.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(chunk, controller) {
            downloaded += chunk.byteLength;
            controller.enqueue(chunk);
        },
    }),
);
const reader = counted
    .pipeThrough(new DecompressionStream("gzip"))
    .pipeThrough(new TextDecoderStream())
    .getReader();

let builder = null as EmbeddingsBuilder | null;
let dim = 0;
let vector = new Float32Array(0);
const seen = new Set<string>();
let lines = 0;
let pending = "";

function progress(): string {
    const seconds = ((performance.now() - started) / 1000).toFixed(0);
    const mb = (downloaded / 1e6).toFixed(0);
    return `${seen.size} words from ${lines} lines, ${mb} MB downloaded, ${seconds}s`;
}

/** Returns false once enough words are collected. */
function consume(line: string): boolean {
    lines++;
    if (!builder) {
        // Header: "<count> <dim>"
        dim = Number(line.split(" ")[1]);
        if (!Number.isInteger(dim) || dim <= 0) {
            throw new Error(`unexpected header line: ${line.slice(0, 80)}`);
        }
        builder = new EmbeddingsBuilder(dim, target);
        vector = new Float32Array(dim);
        return true;
    }
    const space = line.indexOf(" ");
    if (space <= 0) return true;
    const word = normalizeWord(line.slice(0, space));
    if (!WORD_REGEX.test(word) || seen.has(word)) return true;

    const fields = line
        .slice(space + 1)
        .trimEnd()
        .split(" ");
    if (fields.length !== dim) {
        throw new Error(`line ${lines}: expected ${dim} values`);
    }
    for (let i = 0; i < dim; i++) vector[i] = Number(fields[i]);
    builder.add(word, vector);
    seen.add(word);
    if (seen.size % 20_000 === 0) console.log(progress());
    return seen.size < target;
}

read: for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    pending += value;
    let start = 0;
    for (
        let end = pending.indexOf("\n", start);
        end !== -1;
        end = pending.indexOf("\n", start)
    ) {
        const more = consume(pending.slice(start, end));
        start = end + 1;
        if (!more) {
            await reader.cancel();
            break read;
        }
    }
    pending = pending.slice(start);
}
if (pending && seen.size < target) consume(pending);

if (!builder || builder.count === 0) throw new Error("no vectors read");
if (builder.count < target) {
    console.warn(`Source exhausted: only ${builder.count} words`);
}

const bytes = builder.encode();
await mkdir(dirname(out), { recursive: true });
await Bun.write(out, bytes);
console.log(progress());
console.log(`Wrote ${out} (${(bytes.byteLength / 1e6).toFixed(1)} MB)`);
