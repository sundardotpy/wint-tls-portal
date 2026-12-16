// The JSON the agent answers with, and the parser that turns a model reply into it.
import { z } from "zod";
import { BREAK_POINTS, CAUSES, JOURNEYS, OUTCOMES, PATTERNS, TREE_STAGES, TREE_STATES, normaliseStage } from "./framework";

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

const NodeSchema: z.ZodType<DraftNode> = z.lazy(() => z.object({
  id: z.string().min(1),
  stage: z.preprocess((v) => (typeof v === "string" ? normaliseStage(v) : v), z.enum(TREE_STAGES)),
  label: z.string().min(1),
  state: z.enum(TREE_STATES),
  owner: z.string().nullish(),
  cause: z.enum(CAUSES).optional(),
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

export const DraftSchema = z.object({
  journey: z.enum(JOURNEYS),
  problem: z.string(),
  expected: z.string(),
  actual: z.string(),
  breakPoint: z.enum(BREAK_POINTS),
  breakReason: z.string(),
  cause: z.enum(CAUSES),
  escalationTrigger: z.string(),
  action: z.string(),
  actionOwner: z.string(),
  actionDue: dateOrNull,
  outcome: z.enum(OUTCOMES),
  confidence: z.enum(["high", "medium", "low"]),
  confidenceReason: z.string(),
  patternTags: z.array(z.enum(PATTERNS)).default([]),
  timeline: z.array(z.object({
    at: z.string(),
    source: z.enum(["robylon", "slack", "kb", "tl", "system"]),
    ref: z.string(),
    what: z.string(),
  })).default([]),
  tree: NodeSchema,
  sources: z.array(z.object({
    source: z.string(),
    status: z.enum(["ok", "empty", "error"]),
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
