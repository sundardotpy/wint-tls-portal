// Reads for the cases pages: the list, the four analytics numbers, and one case with its threads, saved summary and
// message log. NEEDS_ACTION is the one definition of the Action needed flag.
import "server-only";
import { pool } from "@/core/db";
import { displayText, mentionIds, span } from "./format";
import { resolveNames } from "./names";

export type Priority = "low" | "medium" | "high" | "urgent";
export type ThreadRef = { id: number; channelId: string; channelName: string | null; threadTs: string; addedBy: string; origin: string | null };

// A case "needs action" while it is open and a VIP replied (live, not skipped) after the last "Mark handled".
const NEEDS_ACTION = `(c.status = 'open' and exists (select 1 from case_messages m join case_threads t on t.id = m.thread_id
  where t.case_id = c.id and m.live and m.alert_status is distinct from 'skipped' and m.posted_at > c.acked_at))`;

export type CaseRow = {
  id: number; title: string; status: "open" | "closed"; priority: Priority; ticketUrl: string | null;
  mobile: string | null; email: string | null; threads: ThreadRef[]; messages: number; lastAt: string | null;
  pendingFor: string; needsAction: boolean; summary: string | null; pending: string[]; haystack: string;
};

export async function listCases(): Promise<CaseRow[]> {
  const r = await pool.query(
    `select c.id, c.title, c.status, c.priority, c.ticket_url, c.customer_mobile, c.customer_email, c.started_at, c.closed_at, c.summary_happened, c.summary_pending,
            ${NEEDS_ACTION} as needs_action,
            (select count(*)::int from case_messages m join case_threads t on t.id = m.thread_id where t.case_id = c.id) as messages,
            (select max(m.posted_at) from case_messages m join case_threads t on t.id = m.thread_id where t.case_id = c.id) as last_at,
            (select coalesce(json_agg(json_build_object('id', t.id, 'channelId', t.channel_id, 'channelName', t.channel_name, 'threadTs', t.thread_ts, 'addedBy', t.added_by, 'origin', t.slack_origin) order by t.is_main desc, t.id), '[]'::json) from case_threads t where t.case_id = c.id) as threads,
            (select left(string_agg(m.body, ' '), 20000) from case_messages m join case_threads t on t.id = m.thread_id where t.case_id = c.id) as blob
       from cases c
      order by (c.status = 'open') desc, needs_action desc, array_position(array['urgent','high','medium','low'], c.priority), last_at desc nulls last, c.id desc`);
  const now = Date.now();
  return r.rows.map((x) => ({
    id: x.id, title: x.title, status: x.status, priority: x.priority, ticketUrl: x.ticket_url, mobile: x.customer_mobile, email: x.customer_email,
    threads: x.threads, messages: x.messages, lastAt: x.last_at ? new Date(x.last_at).toISOString() : null,
    pendingFor: span((x.closed_at ? new Date(x.closed_at).getTime() : now) - new Date(x.started_at).getTime()),
    needsAction: x.needs_action, summary: x.summary_happened, pending: x.summary_pending,
    haystack: [x.title, x.status, x.priority, x.customer_mobile, x.customer_email, ...x.threads.map((t: ThreadRef) => `${t.channelName ?? ""} ${t.channelId}`), x.summary_happened, ...x.summary_pending, x.blob].filter(Boolean).join(" "),
  }));
}

export type Stats = { open: number; needsAction: number; avgResolve: string | null; longestResolve: string | null; longestTitle: string | null; closed: number };

export async function getStats(): Promise<Stats> {
  const r = await pool.query(
    `select count(*) filter (where c.status = 'open')::int as open,
            count(*) filter (where ${NEEDS_ACTION})::int as action,
            count(*) filter (where c.status = 'closed')::int as closed,
            avg(extract(epoch from c.closed_at - c.started_at)) filter (where c.status = 'closed' and c.closed_at is not null) as avg_s
       from cases c`);
  const l = await pool.query("select title, extract(epoch from closed_at - started_at) as s from cases where status = 'closed' and closed_at is not null order by s desc limit 1");
  const x = r.rows[0];
  return { open: x.open, needsAction: x.action, closed: x.closed, avgResolve: x.avg_s === null ? null : span(Number(x.avg_s) * 1000), longestResolve: l.rowCount ? span(Number(l.rows[0].s) * 1000) : null, longestTitle: l.rowCount ? l.rows[0].title : null };
}

export type ThreadInfo = ThreadRef & { label: string; messages: number; firstAuthor: string | null; firstText: string | null; firstAt: string | null };

export type CaseDetail = {
  id: number; title: string; status: "open" | "closed"; priority: Priority; createdBy: string; ticketUrl: string | null;
  mobile: string | null; email: string | null; pendingFor: string; needsAction: boolean;
  summary: { happened: string; rootCause: string | null; pending: string[]; unanswered: string[]; at: string; by: string | null; newMessages: number } | null;
  threads: ThreadInfo[];
  /** Everyone who posted, most active first. */
  people: { name: string; count: number }[];
  messages: { id: number; threadId: number; ts: string; author: string; text: string; postedAt: string; live: boolean; alertStatus: "sent" | "failed" | "skipped" | null; alertError: string | null }[];
};

export async function getCase(id: number): Promise<CaseDetail | null> {
  const c = await pool.query(
    `select c.*, ${NEEDS_ACTION} as needs_action,
            (select count(*)::int from case_messages m join case_threads t on t.id = m.thread_id where t.case_id = c.id and m.id > c.summary_upto) as new_messages
       from cases c where c.id = $1`, [id]);
  if (!c.rowCount) return null;
  const x = c.rows[0];
  const [th, ms, pe] = await Promise.all([
    pool.query(
      `select t.id, t.channel_id, t.channel_name, t.thread_ts, t.added_by, t.slack_origin,
              (select count(*)::int from case_messages m where m.thread_id = t.id) as messages,
              f.author as first_author, f.body as first_body, f.posted_at as first_at
         from case_threads t
         left join lateral (select author, body, posted_at from case_messages m where m.thread_id = t.id order by m.posted_at limit 1) f on true
        where t.case_id = $1 order by t.is_main desc, t.id`, [id]),
    pool.query(
      `select m.id, m.thread_id, m.ts, m.author, m.body, m.posted_at, m.live, m.alert_status, m.alert_error
         from case_messages m join case_threads t on t.id = m.thread_id where t.case_id = $1 order by m.posted_at desc limit 1500`, [id]),
    pool.query("select m.author as name, count(*)::int as count from case_messages m join case_threads t on t.id = m.thread_id where t.case_id = $1 group by m.author order by count desc, m.author", [id]),
  ]);
  // Mentions in the bodies (people and groups) become names; looked up once and saved.
  const names = await resolveNames([...th.rows.map((t) => t.first_body ?? ""), ...ms.rows.map((m) => m.body)].flatMap(mentionIds));
  const show = (s: string | null) => (s === null ? null : displayText(s, names));
  return {
    id, title: x.title, status: x.status, priority: x.priority, createdBy: x.created_by, ticketUrl: x.ticket_url, mobile: x.customer_mobile, email: x.customer_email,
    pendingFor: span((x.closed_at ? new Date(x.closed_at).getTime() : Date.now()) - new Date(x.started_at).getTime()), needsAction: x.needs_action,
    summary: x.summary_happened ? { happened: x.summary_happened, rootCause: x.summary_root_cause, pending: x.summary_pending, unanswered: x.summary_unanswered ?? [], at: new Date(x.summary_at).toISOString(), by: x.summary_by, newMessages: x.new_messages } : null,
    threads: th.rows.map((t, i) => ({
      id: t.id, channelId: t.channel_id, channelName: t.channel_name, threadTs: t.thread_ts, addedBy: t.added_by, origin: t.slack_origin,
      label: i === 0 ? "Main thread" : `Sub thread ${i}`, messages: t.messages, firstAuthor: t.first_author, firstText: show(t.first_body)?.slice(0, 160) ?? null, firstAt: t.first_at ? new Date(t.first_at).toISOString() : null,
    })),
    people: pe.rows,
    messages: ms.rows.map((m) => ({ id: Number(m.id), threadId: m.thread_id, ts: m.ts, author: m.author, text: displayText(m.body, names), postedAt: new Date(m.posted_at).toISOString(), live: m.live, alertStatus: m.alert_status, alertError: m.alert_error })),
  };
}
