// Reads for the /robylon page: the saved open tickets, who last synced them, and whether a sync is running right now.
// Syncing itself is in sync.ts. The page only reads the saved copy, so it is always instant.
import "server-only";
import { pool } from "@/core/db";
import { OPEN_STATUSES } from "./sync";
import type { Ticket } from "./summary";

export type Overview = {
  rows: Ticket[];
  lastGood: { at: number; user: string | null; via: string | null } | null;
  lastError: string | null;
  running: { user: string; done: number; total: number } | null;
};

export async function loadTickets(): Promise<Overview> {
  const [t, ok, last, run] = await Promise.all([
    pool.query("select ticket_id, channel, status, owner, subject, created_at, updated_at from robylon_tickets where is_open"),
    pool.query("select finished_at, triggered_by, via from robylon_sync_runs where error is null and finished_at is not null order by id desc limit 1"),
    pool.query("select error from robylon_sync_runs where finished_at is not null order by id desc limit 1"),
    // A run with no finish time is in progress, unless it is old (the server died mid-run; the next slice closes it).
    pool.query("select triggered_by, state from robylon_sync_runs where finished_at is null and started_at > now() - interval '20 minutes' order by id desc limit 1"),
  ]);
  return {
    rows: t.rows.map((r) => ({ id: r.ticket_id, channel: r.channel, status: r.status, owner: r.owner, subject: r.subject, createdAt: new Date(r.created_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString() })),
    lastGood: ok.rows[0] ? { at: new Date(ok.rows[0].finished_at).getTime(), user: ok.rows[0].triggered_by, via: ok.rows[0].via } : null,
    lastError: (last.rows[0]?.error as string | undefined) ?? null,
    running: run.rows[0] ? { user: run.rows[0].triggered_by, done: OPEN_STATUSES.length - (run.rows[0].state?.remaining?.length ?? OPEN_STATUSES.length), total: OPEN_STATUSES.length } : null,
  };
}
