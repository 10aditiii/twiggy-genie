// One shared database connection for the whole app.
// We use the `postgres` driver: it talks plain Postgres, so the same code runs
// against Neon in production and a local Postgres in development and tests.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");

// On serverless, keep the pool tiny. `prepare: false` is needed for Neon's pooled (PgBouncer) URL.
const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };
const client = globalForDb.pg ?? postgres(url, { max: 3, prepare: false });
if (process.env.NODE_ENV !== "production") globalForDb.pg = client; // survive hot reloads in dev

export const db = drizzle(client, { schema });
export { schema };
