// Word vectors: binary format shared by the build script, the engine and the tests.
//
// Layout (little-endian):
//   magic "WGEM" · u32 version · u32 count · u32 dim · u32 vocabBytes
//   vocab: `count` normalized words, "\n"-separated UTF-8, most frequent first
//   zero padding to a 4-byte boundary
//   invNorms: f32[count]       1 / ‖q‖ of each quantized vector
//   vectors:  i8[count × dim]  each L2-normalized vector scaled by 127 / max|component|
//
// cos(a, b) = dot(qa, qb) · invNorm[a] · invNorm[b], exactly the cosine of the
// dequantized vectors: the per-vector scale cancels out.

const MAGIC = 0x4d454757; // "WGEM" read as a little-endian u32
const VERSION = 1;
const HEADER_BYTES = 20;

export interface Embeddings {
    readonly count: number;
    readonly dim: number;
    /** Frequency rank of a normalized word (0 = most frequent), or undefined. */
    rank(word: string): number | undefined;
    /** Writes the unit vector of word `rank` into `out` (length `dim`). */
    unitVector(rank: number, out: Float32Array): void;
}

class PackedEmbeddings implements Embeddings {
    constructor(
        private readonly ranks: Map<string, number>,
        private readonly invNorms: Float32Array,
        private readonly vectors: Int8Array,
        readonly dim: number,
    ) {}

    get count(): number {
        return this.invNorms.length;
    }

    rank(word: string): number | undefined {
        return this.ranks.get(word);
    }

    unitVector(rank: number, out: Float32Array): void {
        const scale = this.invNorms[rank] ?? 0;
        const offset = rank * this.dim;
        for (let i = 0; i < this.dim; i++) {
            out[i] = (this.vectors[offset + i] ?? 0) * scale;
        }
    }
}

export function decodeEmbeddings(buffer: ArrayBuffer): Embeddings {
    const header = new DataView(buffer, 0, HEADER_BYTES);
    if (header.getUint32(0, true) !== MAGIC) {
        throw new Error("not a WikiGuessr embeddings file (bad magic)");
    }
    const version = header.getUint32(4, true);
    if (version !== VERSION) {
        throw new Error(`unsupported embeddings version ${version}`);
    }
    const count = header.getUint32(8, true);
    const dim = header.getUint32(12, true);
    const vocabBytes = header.getUint32(16, true);

    const vocab = new TextDecoder().decode(
        new Uint8Array(buffer, HEADER_BYTES, vocabBytes),
    );
    const ranks = new Map<string, number>();
    let start = 0;
    for (let rank = 0; rank < count; rank++) {
        let end = vocab.indexOf("\n", start);
        if (end === -1) end = vocab.length;
        ranks.set(vocab.slice(start, end), rank);
        start = end + 1;
    }

    const normsOffset = align4(HEADER_BYTES + vocabBytes);
    const vectorsOffset = normsOffset + count * 4;
    if (buffer.byteLength !== vectorsOffset + count * dim) {
        throw new Error("truncated embeddings file");
    }
    return new PackedEmbeddings(
        ranks,
        new Float32Array(buffer, normsOffset, count),
        new Int8Array(buffer, vectorsOffset, count * dim),
        dim,
    );
}

export async function loadEmbeddings(path: string): Promise<Embeddings> {
    return decodeEmbeddings(await Bun.file(path).arrayBuffer());
}

/** Incremental writer: add words in frequency order, then `encode()`. */
export class EmbeddingsBuilder {
    private readonly words: string[] = [];
    private invNorms: Float32Array;
    private vectors: Int8Array;

    constructor(
        readonly dim: number,
        capacity = 1024,
    ) {
        this.invNorms = new Float32Array(capacity);
        this.vectors = new Int8Array(capacity * dim);
    }

    get count(): number {
        return this.words.length;
    }

    /** `vector` need not be normalized. Words must be unique and contain no "\n". */
    add(word: string, vector: ArrayLike<number>): void {
        const rank = this.words.length;
        if (rank === this.invNorms.length) this.grow();
        let maxAbs = 0;
        for (let i = 0; i < this.dim; i++) {
            maxAbs = Math.max(maxAbs, Math.abs(vector[i] ?? 0));
        }
        // L2 normalization does not change the int8 codes: only the direction matters.
        const scale = maxAbs > 0 ? 127 / maxAbs : 0;
        const offset = rank * this.dim;
        let sumSq = 0;
        for (let i = 0; i < this.dim; i++) {
            const q = Math.round((vector[i] ?? 0) * scale);
            this.vectors[offset + i] = q;
            sumSq += q * q;
        }
        this.invNorms[rank] = sumSq > 0 ? 1 / Math.sqrt(sumSq) : 0;
        this.words.push(word);
    }

    encode(): Uint8Array {
        const count = this.words.length;
        const vocab = new TextEncoder().encode(this.words.join("\n"));
        const normsOffset = align4(HEADER_BYTES + vocab.length);
        const vectorsOffset = normsOffset + count * 4;
        const out = new Uint8Array(vectorsOffset + count * this.dim);
        const header = new DataView(out.buffer, 0, HEADER_BYTES);
        header.setUint32(0, MAGIC, true);
        header.setUint32(4, VERSION, true);
        header.setUint32(8, count, true);
        header.setUint32(12, this.dim, true);
        header.setUint32(16, vocab.length, true);
        out.set(vocab, HEADER_BYTES);
        out.set(
            new Uint8Array(this.invNorms.buffer, 0, count * 4),
            normsOffset,
        );
        out.set(
            new Uint8Array(this.vectors.buffer, 0, count * this.dim),
            vectorsOffset,
        );
        return out;
    }

    private grow(): void {
        const capacity = this.invNorms.length * 2;
        const invNorms = new Float32Array(capacity);
        invNorms.set(this.invNorms);
        const vectors = new Int8Array(capacity * this.dim);
        vectors.set(this.vectors);
        this.invNorms = invNorms;
        this.vectors = vectors;
    }
}

function align4(n: number): number {
    return (n + 3) & ~3;
}
