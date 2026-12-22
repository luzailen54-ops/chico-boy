import { PrismaClient } from "../generated/client-commercial/client";

const globalDb = globalThis as typeof globalThis & { db?: PrismaClient };

function createDatabaseClient() {
  if (process.env.NODE_ENV !== "production" || !process.env.DATABASE_URL) {
    return new PrismaClient();
  }

  const url = new URL(process.env.DATABASE_URL);
  if (!url.searchParams.has("connection_limit")) {
    url.searchParams.set("connection_limit", "3");
  }
  return new PrismaClient({ datasourceUrl: url.toString() });
}

export const db = globalDb.db ??= createDatabaseClient();
