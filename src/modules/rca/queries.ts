// Reads and persists RCA sessions, messages (with structured metadata), encrypted PII handles, evidence, and cases.
import "server-only";
import { decryptKey, encryptKey } from "@/core/ai-keys";
import { pool } from "@/core/db";
import { revealFound, type Found, type Typed } from "./found";
import type { PriorSource } from "./harness";
import { fillSql } from "./query";
import type { Summary } from "./summary";

export type RcaSession = {
  id: number;
  name: string;
  title: string;
  status: string;
  confidence: string | null;
  activeCaseId: number | null;
  createdAt: string;
  updatedAt: string;
};

export type RcaMessage = {
  id: number;
  role: string;
  body: string;
  toolName: string | null;
  toolStatus: string | null;
  sourceRef: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type RcaEvidence = {
  id: number;
  kind: string;
  title: string;
  body: string;
  ref: string | null;
  addedBy: string;
  createdAt: string;
};

/** A saved chat in a list. `day` is the IST date it was last used; `caseKey` is what it was opened with. */
export type Chat = { id: number; title: string; status: string; caseKey: string | null; day: string; when: string };

export async function listChats(name: string, limit: number): Promise<Chat[]> {
  const r = await pool.query(
    `select s.id, s.title, s.status, c.case_key as "caseKey",
            to_char(s.updated_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day,
            to_char(s.updated_at at time zone 'Asia/Kolkata', 'DD Mon, HH24:MI') as "when"
       from rca_sessions s left join rca_cases c on c.id = s.active_case_id
      where s.name = $1 and s.status <> 'archived'
      order by s.updated_at desc limit $2`,
    [name, limit],
  );
  return r.rows as Chat[];
}

export async function getSession(id: number): Promise<RcaSession | null> {
  const r = await pool.query(
    `select id, name, title, status, confidence, active_case_id as "activeCaseId",
            created_at::text as "createdAt", updated_at::text as "updatedAt"
       from rca_sessions where id = $1`,
    [id],
  );
  return (r.rows[0] as RcaSession) ?? null;
}

export async function listMessages(sessionId: number): Promise<RcaMessage[]> {
  const r = await pool.query(
    `select id, role, body, tool_name as "toolName", tool_status as "toolStatus",
            source_ref as "sourceRef", metadata - 'result' as metadata, created_at::text as "createdAt"
       from rca_messages where session_id = $1 order by id`,
    [sessionId],
  );
  return r.rows as RcaMessage[];
}

/** The chat a saved record belongs to, for links to the old record page. */
export async function getCaseSession(id: number, ownerName: string): Promise<number | null> {
  const r = await pool.query(
    `select c.session_id as "sessionId" from rca_cases c join rca_sessions s on s.id = c.session_id where c.id = $1 and s.name = $2 and s.status <> 'archived'`,
    [id, ownerName],
  );
  return (r.rows[0] as { sessionId: number } | undefined)?.sessionId ?? null;
}

/** The summary as the signed-in TL sees it: known customer values filled into the database check. */
export function showSummary(summary: Summary, handles: Record<string, string>): Summary {
  return summary.dataCheck
    ? { ...summary, dataCheck: { ...summary.dataCheck, sql: fillSql(summary.dataCheck.sql, handles) } }
    : summary;
}

export async function listEvidence(sessionId: number): Promise<RcaEvidence[]> {
  const r = await pool.query(
    `select id, kind, title, body, ref, added_by as "addedBy", created_at::text as "createdAt"
       from rca_evidence where session_id = $1 order by id`,
    [sessionId],
  );
  return r.rows as RcaEvidence[];
}

/** What earlier turns read (masked), so a follow-up still has the evidence. */
export async function listPriorSources(sessionId: number): Promise<(PriorSource & { tool: string })[]> {
  const r = await pool.query(
    `select metadata->>'label' as label, metadata->>'queryPreview' as "queryPreview", tool_status as status,
            source_ref as ref, metadata->>'result' as text, tool_name as tool,
            metadata->>'customer' as customer, metadata->'contacts' as contacts
       from rca_messages
      where session_id = $1 and role = 'tool' and metadata ? 'result'
      order by id limit 30`,
    [sessionId],
  );
  return r.rows as (PriorSource & { tool: string })[];
}

/** What the TL typed on earlier turns, as handles and links. */
export async function listTyped(sessionId: number): Promise<Typed[]> {
  const r = await pool.query(
    `select metadata->'typed' as typed from rca_messages where session_id = $1 and role = 'tl' and metadata ? 'typed' order by id`,
    [sessionId],
  );
  return (r.rows as { typed: Typed }[]).map((row) => row.typed);
}

/** Loads encrypted session PII handles (never exposed to LLM or plaintext UI). */
export async function getSessionHandles(sessionId: number): Promise<Record<string, string>> {
  const r = await pool.query(`select handles_enc from rca_sessions where id = $1`, [sessionId]);
  const enc = (r.rows[0] as { handles_enc?: string | null } | undefined)?.handles_enc;
  if (!enc) return {};
  const plain = decryptKey(enc);
  if (!plain) return {};
  try {
    const parsed = JSON.parse(plain);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** Encrypts and persists session PII handles for multi-turn continuity. */
export async function saveSessionHandles(sessionId: number, values: Record<string, string>): Promise<void> {
  if (!Object.keys(values).length) return;
  await pool.query(`update rca_sessions set handles_enc = $1, updated_at = now() where id = $2`, [
    encryptKey(JSON.stringify(values)),
    sessionId,
  ]);
}

/** Wipes encrypted PII handles, saved source text and the customer's name when a case is confirmed or archived. */
export async function wipeSessionHandles(sessionId: number): Promise<void> {
  await pool.query(`update rca_messages set metadata = metadata - 'result' - 'customer' where session_id = $1 and role = 'tool'`, [sessionId]);
  // The answer keeps its own copy of the name.
  await pool.query(`update rca_messages set metadata = jsonb_set(metadata, '{found,name}', '""') where session_id = $1 and metadata->'found' ? 'name'`, [sessionId]);
  await pool.query(`update rca_sessions set handles_enc = null, updated_at = now() where id = $1`, [sessionId]);
}

/** A saved chat, ready to show to its TL. An archived one does not open. */
export async function getSessionDetail(sessionId: number, ownerName: string) {
  const session = await getSession(sessionId);
  if (session?.name !== ownerName || session.status === "archived") return null;
  const [rows, handles] = await Promise.all([listMessages(sessionId), getSessionHandles(sessionId)]);
  const messages = rows.map((m) => {
    const { found, summary } = m.metadata as { found?: Found; summary?: Summary };
    return {
      ...m,
      metadata: { ...m.metadata, ...(found && { found: revealFound(found, handles) }), ...(summary && { summary: showSummary(summary, handles) }) },
    };
  });
  return { session, messages };
}
