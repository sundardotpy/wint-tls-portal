// The one place a tool call passes through: strictly read-only and per-connector allowlisted.

/** Words that mean the tool can change or post something. The RCA module only reads, so these are refused. */
const WRITE_WORDS = new Set([
  "SEND", "POST", "REPLY", "UPDATE", "DELETE", "CREATE", "CLOSE", "ASSIGN", "APPROVE", "PUBLISH",
  "WRITE", "UPSERT", "ADD", "REMOVE", "SUBMIT", "PUT", "PATCH", "MUTATE", "COMMENT", "FEEDBACK",
  "CLASSIFY", "ESCALATE", "RESOLVE", "REOPEN", "TAG", "SET", "MARK", "REACT", "SHARE", "EXECUTE",
  "UPLOAD", "IMPORT", "MODIFY", "INSERT", "ATTACH", "TRIGGER", "FOLLOW", "CANCEL", "ARCHIVE",
  "MOVE", "RENAME", "SCHEDULE", "MERGE", "GRANT", "REVOKE", "SUBSCRIBE", "UNSUBSCRIBE", "MANAGE",
]);

export const CX_QA_OPS_READ_ALLOWLIST = new Set([
  "CUSTOM_CX_QA_OPS_SEARCH_KB",
  "CUSTOM_CX_QA_OPS_GET_GAP_TOPIC",
  "CUSTOM_CX_QA_OPS_LIST_OPEN_AGENT_ISSUES",
]);

export const SLACK_READ_ALLOWLIST = new Set([
  "SLACK_SEARCH_MESSAGES",
  "SLACK_FETCH_CONVERSATION_HISTORY",
  "SLACK_FETCH_MESSAGE_THREAD_FROM_A_CONVERSATION",
  "SLACK_FIND_CHANNELS",
]);

export const ROBYLON_READ_ALLOWLIST = new Set([
  "CUSTOM_ROBYLON_SEARCH_CONVERSATIONS",
  "CUSTOM_ROBYLON_GET_CONVERSATION",
  "CUSTOM_ROBYLON_LIST_WORKSPACES",
  "search_conversations",
  "get_conversation",
]);

export const ALL_READ_ALLOWLIST = new Set([
  ...CX_QA_OPS_READ_ALLOWLIST,
  ...SLACK_READ_ALLOWLIST,
  ...ROBYLON_READ_ALLOWLIST,
]);

/** True when the tool could change or post something in any external system. */
export function isWriteTool(slug: string) {
  return slug.split(/[^A-Za-z]+/).some((word) => WRITE_WORDS.has(word.toUpperCase()));
}

/**
 * Layer-3 safe gate: returns null if the slug is permitted to execute, or a refusal reason if blocked.
 * Never permits COMPOSIO_PROXY_EXECUTE, write verbs, or any unapproved CX QA Ops tool.
 */
export function checkReadOnlyGate(slug: string, allow: Set<string> = ALL_READ_ALLOWLIST): string | null {
  if (!slug || slug === "COMPOSIO_PROXY_EXECUTE") return "refused: proxy execution is disabled.";
  if (isWriteTool(slug)) return "refused: the RCA module only reads.";
  if (/cx_qa_ops/i.test(slug) && !CX_QA_OPS_READ_ALLOWLIST.has(slug)) {
    return "refused: CX QA Ops is strictly read-only; only KB search, gap topic, and open-issue reads are allowed.";
  }
  if (!allow.has(slug)) return "refused: that tool is not on the read allowlist.";
  return null;
}

/**
 * Never lets a call ask for internal notes: they have been seen to carry live access tokens, and the
 * transcript without them is what the analysis needs.
 */
export function sanitizeArgs(args: Record<string, unknown>): Record<string, unknown> {
  const out = { ...args };
  const include = out.include;
  if (typeof include === "string") {
    if (/note/i.test(include)) delete out.include;
  } else if (Array.isArray(include)) {
    const kept = include.filter((v) => !(typeof v === "string" && /note/i.test(v)));
    if (kept.length) out.include = kept;
    else delete out.include;
  }
  return out;
}
