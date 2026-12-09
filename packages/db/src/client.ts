import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export { Prisma, PrismaClient } from "./generated/prisma/client";
export type * from "./generated/prisma/models";

let shared: PrismaClient | undefined;

export function createPrismaClient(connectionString: string): PrismaClient {
    return new PrismaClient({
        adapter: new PrismaPg({ connectionString, max: 10 }),
    });
}

export function getPrisma(): PrismaClient {
    if (shared) return shared;
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        throw new Error("DATABASE_URL is required to connect to Postgres");
    }
    shared = createPrismaClient(connectionString);
    return shared;
}

export async function disconnectPrisma(): Promise<void> {
    if (!shared) return;
    const client = shared;
    shared = undefined;
    await client.$disconnect();
}
