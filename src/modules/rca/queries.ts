// Reads the RCA sessions, their messages and the confirmed records.
import "server-only";
import { pool } from "@/core/db";

export type RcaSession = { id: number; name: string; title: string; status: string; createdAt: string; updatedAt: string };
export type RcaMessage = {
  id: number; role: string; body: string; toolName: string | null; toolStatus: string | null; sourceRef: string | null; createdAt: string;
};
export type RcaCase = {
  id: number; sessionId: number; caseKey: string; journey: string | null; problem: string;
  expected: string; actual: string; breakPoint: string | null; breakReason: string; cause: string | null;
  escalationTrigger: string; action: string; actionOwner: string; actionDue: string | null;
  outcome: string | null; confidence: string | null; confidenceReason: string; patternTags: string[];
  confirmedBy: string | null; confirmedAt: string | null; createdAt: string; updatedAt: string;
};

export async function listSessions(limit = 50): Promise<RcaSession[]> {
  const r = await pool.query(
    `select id, name, title, status, created_at::text as "createdAt", updated_at::text as "updatedAt"
       from rca_sessions order by updated_at desc limit $1`, [limit]);
  return r.rows as RcaSession[];
}

export async function getSession(id: number): Promise<RcaSession | null> {
  const r = await pool.query(
    `select id, name, title, status, created_at::text as "createdAt", updated_at::text as "updatedAt"
       from rca_sessions where id = $1`, [id]);
  return (r.rows[0] as RcaSession) ?? null;
}

export async function listMessages(sessionId: number): Promise<RcaMessage[]> {
  const r = await pool.query(
    `select id, role, body, tool_name as "toolName", tool_status as "toolStatus", source_ref as "sourceRef", created_at::text as "createdAt"
       from rca_messages where session_id = $1 order by id`, [sessionId]);
  return r.rows as RcaMessage[];
}

export async function listCases(limit = 50): Promise<RcaCase[]> {
  const r = await pool.query(
    `select id, session_id as "sessionId", case_key as "caseKey", journey, problem, expected, actual,
            break_point as "breakPoint", break_reason as "breakReason", cause, escalation_trigger as "escalationTrigger",
            action, action_owner as "actionOwner", action_due::text as "actionDue", outcome, confidence,
            confidence_reason as "confidenceReason", pattern_tags as "patternTags",
            confirmed_by as "confirmedBy", confirmed_at::text as "confirmedAt",
            created_at::text as "createdAt", updated_at::text as "updatedAt"
       from rca_cases order by updated_at desc limit $1`, [limit]);
  return r.rows as RcaCase[];
}

export type RcaEvidence = {
  id: number; kind: string; title: string; body: string; ref: string | null; addedBy: string; createdAt: string;
};

/** One record with everything the page shows: the timeline, the tree and the sources. */
export type RcaCaseDetail = RcaCase & { timeline: unknown; tree: unknown; sources: unknown };

export async function getCaseDetail(id: number): Promise<RcaCaseDetail | null> {
  const r = await pool.query(
    `select id, session_id as "sessionId", case_key as "caseKey", journey, problem, expected, actual,
            break_point as "breakPoint", break_reason as "breakReason", cause, escalation_trigger as "escalationTrigger",
            action, action_owner as "actionOwner", action_due::text as "actionDue", outcome, confidence,
            confidence_reason as "confidenceReason", pattern_tags as "patternTags",
            confirmed_by as "confirmedBy", confirmed_at::text as "confirmedAt",
            created_at::text as "createdAt", updated_at::text as "updatedAt",
            timeline, tree, sources
       from rca_cases where id = $1`, [id]);
  return (r.rows[0] as RcaCaseDetail) ?? null;
}

export async function listEvidence(sessionId: number): Promise<RcaEvidence[]> {
  const r = await pool.query(
    `select id, kind, title, body, ref, added_by as "addedBy", created_at::text as "createdAt"
       from rca_evidence where session_id = $1 order by id`, [sessionId]);
  return r.rows as RcaEvidence[];
}
