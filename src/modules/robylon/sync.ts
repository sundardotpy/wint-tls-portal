// Pulls every non-closed chat and email ticket from Robylon (metadata only, no transcripts) into robylon_tickets, in slices.
// Serverless functions are short, so a sync is a run (robylon_sync_runs) that any slice can advance: `state` holds the statuses
// still to pull and the page cursor, and each page is saved as it arrives. A slice stops when its time budget is used up and the
// next one (a browser loop, or the webhook chaining itself) carries on. lease_until keeps two slices from running at once.
// The run uses the connection of whoever started it (triggered_by), so one person's login is not used up by everyone else.
import "server-only";
import { pool } from "@/core/db";
import { connectionInfo, NotConnected } from "./connection";
import { openMcp, RateLimited } from "./mcp";
import { AI_OWNER, UNASSIGNED, type Ticket } from "./summary";

const WINDOW_DAYS = 89; // Robylon allows at most 90 days per search, by last activity: a ticket quiet for longer is not visible
const STALE_MIN = 20; // a run with no finish time older than this died mid-way
const LEASE_SEC = 90;
// Every chat_status except CLOSED. ponytail: hard-coded from the workspace's list, re-read it if Robylon adds a status.
export const OPEN_STATUSES = ["OPEN", "PENDING", "WAITING_ON_AGENT", "Answered", "Customer reponded", "Entity Escalation", "External Dependency", "Hold", "Internal Dependency", "Pending email sent", "Repayment", "Repayment External Dependency"];

type Row = {
  ticket_id: string; channel_group: string; resolution_status: string; subject: string | null; created_at: string; updated_at: string;
  handled_by?: { name: string | null; type: string } | null;
};
type Page = { conversations: Row[]; next_cursor?: string };
type State = { remaining: string[]; cursor: string | null };

export type Step =
  | { phase: "idle" }                                                       // nothing running and nothing started
  | { phase: "busy"; user: string; done: number; total: number }           // another slice holds the lease
  | { phase: "running"; user: string; done: number; total: number; tickets: number }
  | { phase: "done"; user: string; tickets: number }
  | { phase: "error"; error: string; needsConnect?: boolean };

const owner = (r: Row) => (r.handled_by?.type === "SERVER" ? AI_OWNER : r.handled_by?.name?.trim() || UNASSIGNED);
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

async function closeStale() {
  await pool.query(`update robylon_sync_runs set finished_at = now(), error = 'timed out' where finished_at is null and started_at < now() - $1 * interval '1 minute'`, [STALE_MIN]);
}

export async function activeRun() {
  const r = await pool.query("select id, triggered_by, via, state, pages from robylon_sync_runs where finished_at is null order by id desc limit 1");
  return r.rows[0] as { id: number; triggered_by: string; via: string; state: State; pages: number } | undefined;
}

async function saveRows(runId: number, rows: Ticket[]) {
  if (!rows.length) return;
  await pool.query(
    `insert into robylon_tickets (ticket_id, channel, status, owner, subject, created_at, updated_at, is_open, synced_at, run_id)
     select u.*, true, now(), $8 from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[], $7::timestamptz[]) as u
     on conflict (ticket_id) do update set channel = excluded.channel, status = excluded.status, owner = excluded.owner, subject = excluded.subject,
       created_at = excluded.created_at, updated_at = excluded.updated_at, is_open = true, synced_at = now(), run_id = excluded.run_id`,
    [rows.map((t) => t.id), rows.map((t) => t.channel), rows.map((t) => t.status), rows.map((t) => t.owner), rows.map((t) => t.subject), rows.map((t) => t.createdAt), rows.map((t) => t.updatedAt), runId],
  );
}

/**
 * Advance the sync by one slice of at most `budgetMs`. `start` begins a run with `user`'s connection when none is running;
 * without it this only carries on an existing run. Never throws: problems come back as { phase: "error" }.
 */
export async function advance(o: { user: string; via: "manual" | "webhook"; budgetMs: number; start: boolean }): Promise<Step> {
  const t0 = Date.now(), deadline = t0 + o.budgetMs;
  try {
    await closeStale();
    let run = await activeRun();
    if (!run) {
      if (!o.start) return { phase: "idle" };
      if (!(await connectionInfo(o.user))) throw new NotConnected(o.user);
      try {
        const r = await pool.query("insert into robylon_sync_runs (triggered_by, via, state) values ($1, $2, $3) returning id", [o.user, o.via, { remaining: OPEN_STATUSES, cursor: null } satisfies State]);
        run = { id: r.rows[0].id, triggered_by: o.user, via: o.via, state: { remaining: OPEN_STATUSES, cursor: null }, pages: 0 };
      } catch { // someone else started one a moment ago (unique index): join theirs
        run = await activeRun();
        if (!run) return { phase: "idle" };
      }
    }
    const total = OPEN_STATUSES.length;
    const claim = await pool.query(
      "update robylon_sync_runs set lease_until = now() + $2 * interval '1 second' where id = $1 and (lease_until is null or lease_until < now()) returning state",
      [run.id, LEASE_SEC],
    );
    if (!claim.rowCount) return { phase: "busy", user: run.triggered_by, done: total - run.state.remaining.length, total };
    const state: State = claim.rows[0].state;
    try {
      const mcp = await openMcp(run.triggered_by, deadline);
      while (state.remaining.length && Date.now() < deadline - 6_000) { // leave room for one more page and the bookkeeping
        const status = state.remaining[0];
        const p = await mcp.call<Page>("search_conversations", {
          limit: 50, cursor: state.cursor ?? undefined, start_date: day(Date.now() - WINDOW_DAYS * 864e5), end_date: day(Date.now()),
          filters: { channels: ["WHATSAPP", "ROBYLON_EMAIL", "ROBYLON"], chat_status: [status] },
        });
        // One search per status, not one with every status: Robylon silently drops most rows from a many-status query.
        const rows: Ticket[] = p.conversations.filter((r) => r.channel_group === "CHAT" || r.channel_group === "TICKET").map((r) => ({
          id: r.ticket_id, channel: r.channel_group === "CHAT" ? "chat" : "email", status: r.resolution_status, owner: owner(r), createdAt: r.created_at, updatedAt: r.updated_at, subject: r.subject ?? "",
        }));
        await saveRows(run.id, rows);
        if (p.next_cursor) state.cursor = p.next_cursor; else { state.remaining.shift(); state.cursor = null; }
        await pool.query("update robylon_sync_runs set state = $2, pages = pages + 1, lease_until = now() + $3 * interval '1 second' where id = $1", [run.id, state, LEASE_SEC]);
      }
    } catch (e) {
      if (!(e instanceof RateLimited)) throw e; // rate limited: end the slice, the next one waits it out
    }
    const done = total - state.remaining.length;
    if (state.remaining.length) {
      await pool.query("update robylon_sync_runs set lease_until = null where id = $1", [run.id]);
      const n = await pool.query("select count(*)::int n from robylon_tickets where run_id = $1", [run.id]);
      return { phase: "running", user: run.triggered_by, done, total, tickets: n.rows[0].n };
    }
    // Everything pulled: what this run did not see is no longer open.
    const c = await pool.connect();
    try {
      await c.query("begin");
      await c.query("update robylon_tickets set is_open = false where is_open and run_id is distinct from $1", [run.id]);
      const n = await c.query("select count(*)::int n from robylon_tickets where run_id = $1", [run.id]);
      await c.query("update robylon_sync_runs set finished_at = now(), tickets = $2, lease_until = null where id = $1", [run.id, n.rows[0].n]);
      await c.query("commit");
      return { phase: "done", user: run.triggered_by, tickets: n.rows[0].n as number };
    } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const run = await activeRun().catch(() => undefined);
    if (run && !(e instanceof NotConnected && e.user !== run.triggered_by)) {
      await pool.query("update robylon_sync_runs set finished_at = now(), error = $2, lease_until = null where id = $1", [run.id, message]).catch(() => {});
    }
    return { phase: "error", error: message, needsConnect: e instanceof NotConnected };
  }
}
