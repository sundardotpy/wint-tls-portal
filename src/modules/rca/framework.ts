// The RCA vocabulary: the five handoffs a case can break at, the eight causes, the journeys, and the P1-P5 patterns from the 16 Dec 2026 CX report.

export const HANDOFFS = [
  "customer_to_bot",
  "bot_to_agent",
  "agent_to_internal_team",
  "internal_to_issuer",
  "back_to_customer",
] as const;
export type Handoff = (typeof HANDOFFS)[number];
export const HANDOFF_LABEL: Record<Handoff, string> = {
  customer_to_bot: "Customer → bot",
  bot_to_agent: "Bot → agent",
  agent_to_internal_team: "Agent → internal team",
  internal_to_issuer: "Internal team → issuer",
  back_to_customer: "Back to customer",
};

export const CAUSES = [
  "knowledge_base",
  "bot",
  "agent",
  "internal_process",
  "product_tech",
  "partner",
  "customer_side",
  "not_established",
] as const;
export type Cause = (typeof CAUSES)[number];

/** The break point of a case: one of the five handoffs, or not established. */
export const BREAK_POINTS = [...HANDOFFS, "not_established"] as const;
export type BreakPoint = (typeof BREAK_POINTS)[number];
export const BREAK_POINT_LABEL: Record<BreakPoint, string> = {
  ...HANDOFF_LABEL,
  not_established: "Not established",
};

export const CAUSE_LABEL: Record<Cause, string> = {
  knowledge_base: "Knowledge base",
  bot: "Bot",
  agent: "Agent",
  internal_process: "Internal process",
  product_tech: "Product or tech",
  partner: "Partner",
  customer_side: "Customer side",
  not_established: "Not established",
};

export const JOURNEYS = [
  "kyc",
  "buy_payment",
  "sell_order",
  "repayment",
  "tds_form121",
  "sip",
  "referral",
  "account",
  "other",
] as const;
export type Journey = (typeof JOURNEYS)[number];
export const JOURNEY_LABEL: Record<Journey, string> = {
  kyc: "KYC",
  buy_payment: "Buy payment",
  sell_order: "Sell order",
  repayment: "Repayment",
  tds_form121: "TDS / Form 121",
  sip: "SIP",
  referral: "Referral",
  account: "Account",
  other: "Other",
};

export const PATTERNS = ["P1", "P2", "P3", "P4", "P5"] as const;
export type Pattern = (typeof PATTERNS)[number];
export const PATTERN_LABEL: Record<Pattern, string> = {
  P1: "Closed while unresolved",
  P2: "Second failure after the first issue",
  P3: "Money or TDS delay waits on issuer or bank",
  P4: "Bot restates and never hands over",
  P5: "Slow human queue after handover",
};

export const OUTCOMES = ["fixed", "compensated", "closed_without_fix", "open", "unknown"] as const;
export type Outcome = (typeof OUTCOMES)[number];
export const OUTCOME_LABEL: Record<Outcome, string> = {
  fixed: "Fixed",
  compensated: "Compensated",
  closed_without_fix: "Closed without a fix",
  open: "Open",
  unknown: "Unknown",
};

/** Where a timeline line came from. */
export const TIMELINE_SOURCES = ["robylon", "slack", "kb", "tl", "system"] as const;
export type TimelineSource = (typeof TIMELINE_SOURCES)[number];
export const SOURCE_LABEL: Record<TimelineSource, string> = {
  robylon: "Robylon",
  slack: "Slack",
  kb: "Knowledge base",
  tl: "you",
  system: "portal",
};

export const TREE_STATES = ["ok", "late", "wrong", "no_owner", "not_happened", "unknown"] as const;
export type TreeState = (typeof TREE_STATES)[number];
export const TREE_STATE_LABEL: Record<TreeState, string> = {
  ok: "Worked",
  late: "Late",
  wrong: "Wrong",
  no_owner: "No owner",
  not_happened: "Never happened",
  unknown: "Unknown",
};

/** The stages a tree node can sit on: the five handoffs, the two ends, and unknown. */
export const TREE_STAGES = [...HANDOFFS, "customer", "issuer", "unknown"] as const;
export type TreeStage = (typeof TREE_STAGES)[number];

const STAGE_SET = new Set<string>(TREE_STAGES);

/**
 * The stage a model wrote, put back onto the list. A stage it cannot name becomes "unknown" rather than
 * failing the whole record over one word.
 */
export function normaliseStage(value: string): TreeStage {
  const key = value.toLowerCase().replace(/[^a-z]+/g, "_");
  if (STAGE_SET.has(key)) return key as TreeStage;
  const has = (...words: string[]) => words.some((w) => key.includes(w));
  if (has("customer", "client", "user") && has("bot", "ai", "chatbot")) return "customer_to_bot";
  if (has("bot", "ai", "chatbot") && has("agent", "human", "handover", "advisor")) return "bot_to_agent";
  if (has("customer", "client", "user") && has("agent", "human", "handover", "advisor")) return "bot_to_agent";
  if (has("agent", "human", "advisor") && has("internal", "ops", "team", "support", "backoffice")) return "agent_to_internal_team";
  if (has("internal", "ops", "team", "support", "backoffice") && has("issuer", "bank", "nse", "nsdl", "partner")) return "internal_to_issuer";
  if (has("issuer", "bank", "nse", "nsdl") && has("internal", "ops", "team", "support", "backoffice")) return "internal_to_issuer";
  if (has("back", "final", "reply", "response", "closure", "closed", "customer")) return "back_to_customer";
  // One end of the chain on its own is still a place in it.
  if (has("issuer", "bank", "nse", "nsdl")) return "issuer";
  if (has("customer", "client", "user")) return "customer";
  if (has("bot", "ai", "chatbot")) return "customer_to_bot";
  return "unknown";
}

/** The label for a value from a fixed list, or the value itself when it is not on the list. */
export function labelOf<T extends string>(map: Record<T, string>, value: string) {
  return (map as Record<string, string>)[value] ?? value;
}
