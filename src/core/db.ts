// The one Postgres pool (local Docker or Neon's pooled URL) and the Drizzle client built on it.
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

// One pool per server instance. Works with local Postgres and Neon's pooled URL.
const globalForDb = globalThis as unknown as { pool?: Pool };

export const pool =
  globalForDb.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
  });

if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

export const db = drizzle(pool);
