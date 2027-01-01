// The one Postgres pool (Neon's pooled URL).
import { Pool } from "pg";

// One pool per server instance. Works with local Postgres and Neon's pooled URL.
const globalForDb = globalThis as unknown as { pool?: Pool };

export const pool =
  globalForDb.pool ??
  new Pool({
    // pg already treats these modes as verify-full; saying so stops its warning on every start.
    connectionString: process.env.DATABASE_URL?.replace(/sslmode=(prefer|require|verify-ca)\b/, "sslmode=verify-full"),
    max: 5,
    // A new connection to Neon costs about 250 ms and pg drops an idle one after 10 s, so every click after a short pause was slow.
    idleTimeoutMillis: 60_000,
    keepAlive: true,
  });

// Neon can close an idle connection; without a listener that would end the process. The pool opens a new one by itself.
if (!pool.listenerCount("error")) pool.on("error", (e) => console.warn("[db] idle connection closed:", e.message));

if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;
