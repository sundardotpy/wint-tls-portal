// Reads and persists RCA sessions, messages (with structured metadata), encrypted PII handles, evidence, and cases.
import "server-only";
import { decryptKey, encryptKey } from "@/core/ai-keys";
import { pool } from "@/core/db";
import { revealFound, type Found, type Typed } from "./found";
import type { PriorSource } from "./harness";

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

export type RcaCase = {
  id: number;
  sessionId: number;
  caseKey: string;
  journey: string | null;
  problem: string;
  expected: string;
  actual: string;
  breakPoint: string | null;
  breakReason: string;
  cause: string | null;
  escalationTrigger: string;
  action: string;
  actionOwner: string;
  actionDue: string | null;
  outcome: string | null;
  confidence: string | null;
  confidenceReason: string;
  patternTags: string[];
  confirmedBy: string | null;
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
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

/** One record with everything the page shows: write-up, interactive card graph, timeline, tree, and sources. */
export type RcaCaseDetail = RcaCase & {
  writeup: string;
  graph: unknown;
  timeline: unknown;
  tree: unknown;
  sources: unknown;
};

export async function listSessions(name: string, limit = 40): Promise<RcaSession[]> {
  const r = await pool.query(
    `select id, name, title, status, confidence, active_case_id as "activeCaseId",
            created_at::text as "createdAt", updated_at::text as "updatedAt"
       from rca_sessions
      where name = $1 and status <> 'archived'
      order by updated_at desc limit $2`,
    [name, limit],
  );
  return r.rows as RcaSession[];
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

export async function listCases(ownerName: string, limit = 50): Promise<RcaCase[]> {
  const r = await pool.query(
    `select c.id, c.session_id as "sessionId", c.case_key as "caseKey", c.journey, c.problem, c.expected, c.actual,
            c.break_point as "breakPoint", c.break_reason as "breakReason", c.cause, c.escalation_trigger as "escalationTrigger",
            c.action, c.action_owner as "actionOwner", c.action_due::text as "actionDue", c.outcome, c.confidence,
            c.confidence_reason as "confidenceReason", c.pattern_tags as "patternTags",
            c.confirmed_by as "confirmedBy", c.confirmed_at::text as "confirmedAt",
            c.created_at::text as "createdAt", c.updated_at::text as "updatedAt"
       from rca_cases c
       join rca_sessions s on s.id = c.session_id
      where s.name = $1
      order by c.updated_at desc limit $2`,
    [ownerName, limit],
  );
  return r.rows as RcaCase[];
}

export async function getCaseDetail(id: number, ownerName?: string): Promise<RcaCaseDetail | null> {
  const r = ownerName
    ? await pool.query(
        `select c.id, c.session_id as "sessionId", c.case_key as "caseKey", c.journey, c.problem, c.expected, c.actual,
                c.break_point as "breakPoint", c.break_reason as "breakReason", c.cause, c.escalation_trigger as "escalationTrigger",
                c.action, c.action_owner as "actionOwner", c.action_due::text as "actionDue", c.outcome, c.confidence,
                c.confidence_reason as "confidenceReason", c.pattern_tags as "patternTags",
                c.confirmed_by as "confirmedBy", c.confirmed_at::text as "confirmedAt",
                c.created_at::text as "createdAt", c.updated_at::text as "updatedAt",
                c.writeup, c.graph, c.timeline, c.tree, c.sources
           from rca_cases c
           join rca_sessions s on s.id = c.session_id
          where c.id = $1 and s.name = $2`,
        [id, ownerName],
      )
    : await pool.query(
        `select id, session_id as "sessionId", case_key as "caseKey", journey, problem, expected, actual,
                break_point as "breakPoint", break_reason as "breakReason", cause, escalation_trigger as "escalationTrigger",
                action, action_owner as "actionOwner", action_due::text as "actionDue", outcome, confidence,
                confidence_reason as "confidenceReason", pattern_tags as "patternTags",
                confirmed_by as "confirmedBy", confirmed_at::text as "confirmedAt",
                created_at::text as "createdAt", updated_at::text as "updatedAt",
                writeup, graph, timeline, tree, sources
           from rca_cases where id = $1`,
        [id],
      );
  return (r.rows[0] as RcaCaseDetail) ?? null;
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

/** Wipes encrypted PII handles and saved source text when a case is confirmed or archived. */
export async function wipeSessionHandles(sessionId: number): Promise<void> {
  await pool.query(`update rca_messages set metadata = metadata - 'result' - 'customer' where session_id = $1 and role = 'tool'`, [sessionId]);
  await pool.query(`update rca_sessions set handles_enc = null, updated_at = now() where id = $1`, [sessionId]);
}

/** Loads a full session (messages, evidence, active case) for restoring the chat workspace. */
export async function getSessionDetail(sessionId: number, ownerName?: string) {
  const session = await getSession(sessionId);
  if (!session) return null;
  if (ownerName && session.name !== ownerName) return null;
  const [rows, evidence, activeCase, handles] = await Promise.all([
    listMessages(sessionId),
    listEvidence(sessionId),
    session.activeCaseId ? getCaseDetail(session.activeCaseId) : Promise.resolve(null),
    getSessionHandles(sessionId),
  ]);
  const messages = rows.map((m) => {
    const found = m.metadata.found as Found | undefined;
    return found ? { ...m, metadata: { ...m.metadata, found: revealFound(found, handles) } } : m;
  });
  return { session, messages, evidence, activeCase };
}
