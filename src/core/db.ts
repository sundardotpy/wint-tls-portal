// The one Postgres pool (Neon's pooled URL).
import { Pool } from "pg";

// One pool per server instance. Works with local Postgres and Neon's pooled URL.
const globalForDb = globalThis as unknown as { pool?: Pool };

export const pool =
  globalForDb.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
  });

if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;
