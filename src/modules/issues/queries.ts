// Reads for the Issues pages.
import "server-only";
import { pool } from "@/core/db";
import type { Issue, IssueType } from "./types";

const SELECT = `select i.id, i.type, i.status, i.title, i.description, i.channel_id as "channelId", i.thread_ts as "threadTs", i.reporter_name as reporter,
  p.name as owner, p.avatar_url as "ownerAvatar", i.notify_error as "notifyError", i.raised_at as "raisedAt", i.started_at as "startedAt", i.resolved_at as "resolvedAt"
  from issues i left join people p on p.id = i.owner_id`;

/** Everything open, newest first, and the latest 50 resolved. Dismissed items are left out. */
export async function listIssues(type: IssueType | null): Promise<Issue[]> {
  const [open, done] = await Promise.all([
    pool.query(`${SELECT} where i.status in ('raised', 'in_progress') and ($1::text is null or i.type = $1) order by i.raised_at desc`, [type]),
    pool.query(`${SELECT} where i.status = 'resolved' and ($1::text is null or i.type = $1) order by i.resolved_at desc limit 50`, [type]),
  ]);
  return [...open.rows, ...done.rows] as Issue[];
}

export async function getIssue(id: number): Promise<Issue | null> {
  return ((await pool.query(`${SELECT} where i.id = $1`, [id])).rows[0] as Issue | undefined) ?? null;
}
