// The JSON the agent answers with, and the parser that turns a model reply into it.
import { z } from "zod";
import {
  BREAK_POINTS, CAUSES, JOURNEYS, OUTCOMES, PATTERNS, TREE_STAGES, TREE_STATES, normaliseStage,
} from "./framework";

/** One node of the cause tree, as the agent writes it. */
export type DraftNode = {
  id: string;
  stage: string;
  label: string;
  state: string;
  owner?: string | null;
  cause?: string;
  ref?: string;
  children?: DraftNode[];
};

/**
 * A value from a fixed list. One the agent got wrong becomes the honest fallback rather than a failed
 * record: a whole analysis is worth more than the one word it misnamed.
 */
function oneOf<T extends string>(values: readonly T[], fallback: T) {
  const set = new Set<string>(values);
  return z.preprocess(
    (v) => (typeof v === "string" && set.has(v) ? v : fallback),
    z.enum(values as unknown as [T, ...T[]]),
  );
}

/** A value from a fixed list that may be left out. One the agent got wrong is left out. */
function optionalOneOf<T extends string>(values: readonly T[]) {
  const set = new Set<string>(values);
  return z.preprocess(
    (v) => (typeof v === "string" && set.has(v) ? v : undefined),
    z.enum(values as unknown as [T, ...T[]]).optional(),
  );
}

const NodeSchema: z.ZodType<DraftNode> = z.lazy(() => z.object({
  id: z.string().min(1),
  stage: z.preprocess((v) => (typeof v === "string" ? normaliseStage(v) : v), z.enum(TREE_STAGES)),
  label: z.string().min(1),
  state: oneOf(TREE_STATES, "unknown"),
  owner: z.string().nullish(),
  cause: optionalOneOf(CAUSES),
  ref: z.string().optional(),
  children: z.array(NodeSchema).optional(),
}));

/** A due date the database will accept: a date the model wrote, or nothing. "Not established" is nothing. */
const dateOrNull = z.union([z.string(), z.null(), z.undefined()]).transform((v) => {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
});

const PATTERN_SET = new Set<string>(PATTERNS);

export const DraftSchema = z.object({
  journey: oneOf(JOURNEYS, "other"),
  problem: z.string(),
  expected: z.string(),
  actual: z.string(),
  breakPoint: oneOf(BREAK_POINTS, "not_established"),
  breakReason: z.string(),
  cause: oneOf(CAUSES, "not_established"),
  escalationTrigger: z.string(),
  action: z.string(),
  actionOwner: z.string(),
  actionDue: dateOrNull,
  outcome: oneOf(OUTCOMES, "unknown"),
  confidence: oneOf(["high", "medium", "low"] as const, "medium"),
  confidenceReason: z.string(),
  patternTags: z.preprocess(
    (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && PATTERN_SET.has(x)) : []),
    z.array(z.enum(PATTERNS)),
  ).default([]),
  timeline: z.array(z.object({
    at: z.string(),
    source: oneOf(["robylon", "slack", "kb", "tl", "system"] as const, "system"),
    ref: z.string(),
    what: z.string(),
  })).default([]),
  tree: NodeSchema,
  sources: z.array(z.object({
    source: z.string(),
    status: oneOf(["ok", "empty", "error"] as const, "empty"),
    ref: z.string(),
    note: z.string(),
  })).default([]),
});

export type Draft = z.infer<typeof DraftSchema>;

/** Pulls the JSON out of a model reply and checks it against the schema. */
export function parseDraft(text: string): { ok: true; draft: Draft } | { ok: false; error: string } {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return { ok: false, error: "The reply had no JSON in it." };
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return { ok: false, error: "The reply was not valid JSON." };
  }
  const parsed = DraftSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  }
  return { ok: true, draft: parsed.data };
}
