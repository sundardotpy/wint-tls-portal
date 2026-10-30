// The delivery log: one row for every try at a scheduled Slack post. Writing it never blocks or breaks a post (a failure to log is ignored).
import "server-only";
import { pool } from "@/core/db";
import { todayIST } from "@/core/dates";

export type Via = "cron" | "verify" | "admin";
export type Outcome = "posted" | "failed" | "resent" | "missed" | "skipped";

export async function logAttempt(kind: string, via: Via, outcome: Outcome, detail?: string) {
  try {
    await pool.query("insert into slack_daily_log (kind, post_date, via, outcome, detail) values ($1, $2, $3, $4, $5)", [kind, todayIST(), via, outcome, detail?.slice(0, 300) ?? null]);
  } catch { /* the table may not exist yet; never let the log stop a post */ }
}

export type LogRow = { kind: string; day: string; at: string; via: string; outcome: string; detail: string | null };

export async function recentLog(limit = 14): Promise<LogRow[]> {
  try {
    const r = await pool.query("select kind, to_char(post_date, 'YYYY-MM-DD') as day, at, via, outcome, detail from slack_daily_log order by id desc limit $1", [limit]);
    return r.rows.map((x) => ({ kind: x.kind, day: x.day, at: new Date(x.at).toISOString(), via: x.via, outcome: x.outcome, detail: x.detail }));
  } catch {
    return [];
  }
}
