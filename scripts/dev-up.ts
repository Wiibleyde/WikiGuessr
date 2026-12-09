// One-shot local setup: .env files from their examples, Postgres up, migrations applied.
//   bun run dev:up            then   bun run dev
//   bun run dev:up --fresh    drops the database volume first
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const fresh = process.argv.includes("--fresh");
const compose = ["docker", "compose", "-f", "docker/compose.dev.yml"];
const envExamples = [
    "apps/api/.env.example",
    "apps/web/.env.example",
    "packages/db/.env.example",
];

async function run(command: string[]): Promise<void> {
    const proc = Bun.spawn(command, {
        cwd: root,
        stdout: "pipe",
        stderr: "pipe",
    });
    const [stdout, stderr, exitCode] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited,
    ]);
    if (exitCode !== 0) {
        process.stderr.write(stdout + stderr);
        throw new Error(`failed (exit ${exitCode}): ${command.join(" ")}`);
    }
}

async function ensureEnvFiles(): Promise<void> {
    for (const example of envExamples) {
        const source = Bun.file(resolve(root, example));
        if (!(await source.exists())) continue;
        const target = resolve(root, example.replace(/\.example$/, ""));
        if (await Bun.file(target).exists()) continue;
        await Bun.write(target, source);
        console.info(`• created ${example.replace(/\.example$/, "")}`);
    }
}

try {
    await ensureEnvFiles();
    if (fresh) {
        console.info("• --fresh: removing the database volume");
        await run([...compose, "down", "--volumes"]);
    }
    console.info("• starting Postgres");
    await run([...compose, "up", "--detach", "--wait"]);
    console.info("• applying migrations");
    await run(["bun", "run", "db:migrate:deploy"]);
} catch (error) {
    console.error(
        `✗ ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
}

const vectors = Bun.file(resolve(root, "apps/api/data/fr-embeddings.bin"));
console.info(`
WikiGuessr dev stack is up.
  Postgres  postgresql://wikiguessr:wikiguessr@localhost:5434/wikiguessr
${(await vectors.exists()) ? "" : "  Vectors   missing: run `bun run embeddings` once for semantic hints (~200 MB download)\n"}
Next: bun run dev  →  web http://localhost:3000, API http://localhost:3001/api`);
