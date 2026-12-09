import { defineConfig } from "prisma/config";

const databaseUrl = process.env.DATABASE_URL;

export default defineConfig({
    schema: "prisma/schema.prisma",
    migrations: {
        path: "prisma/migrations",
    },
    // `prisma generate` runs at install time without a database (CI, Docker build):
    // only commands that need one fail on its absence.
    ...(databaseUrl ? { datasource: { url: databaseUrl } } : {}),
});
