// Interactive node-of-cards graph contract: schema, normalisation, validation, and legacy tree conversion.
import { z } from "zod";
import { CAUSE_LABEL, HANDOFF_LABEL } from "./framework";
import type { TreeNode } from "./tree";

export const NODE_KINDS = ["symptom", "robylon", "kb", "slack", "sql", "handoff", "cause", "action"] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const BADGE_TONES = ["urgent", "high_risk", "verified", "gap", "neutral"] as const;
export type BadgeTone = (typeof BADGE_TONES)[number];

export const ROW_TONES = ["ok", "warn", "bad", "neutral"] as const;
export type RowTone = (typeof ROW_TONES)[number];

export const EDGE_TONES = ["break", "support", "normal"] as const;
export type EdgeTone = (typeof EDGE_TONES)[number];

const CardRowSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  value: z.string().min(1),
  tone: z.enum(ROW_TONES).optional().default("neutral"),
  ref: z.string().optional(),
});

const CardNodeSchema = z.object({
  id: z.string().min(1),
  column: z.number().int().min(0).max(5).default(0),
  kind: z.enum(NODE_KINDS).catch("handoff"),
  typeLabel: z.string().min(1),
  title: z.string().min(1),
  badge: z.object({
    label: z.string().min(1),
    tone: z.enum(BADGE_TONES).catch("neutral"),
  }).optional(),
  stage: z.string().optional(),
  owner: z.string().nullish(),
  ref: z.string().optional(),
  rows: z.array(CardRowSchema).default([]),
});

const CardEdgeSchema = z.object({
  id: z.string().min(1),
  fromNode: z.string().min(1),
  fromRow: z.string().optional(),
  toNode: z.string().min(1),
  toRow: z.string().optional(),
  label: z.string().optional(),
  tone: z.enum(EDGE_TONES).catch("normal"),
});

export const RcaGraphSchema = z.object({
  nodes: z.array(CardNodeSchema).min(1),
  edges: z.array(CardEdgeSchema).default([]),
});

export type CardRow = z.infer<typeof CardRowSchema>;
export type CardNode = z.infer<typeof CardNodeSchema>;
export type CardEdge = z.infer<typeof CardEdgeSchema>;
export type RcaGraph = z.infer<typeof RcaGraphSchema>;

/**
 * Normalises a model-produced graph: deduplicates node IDs, drops edges whose source or target node
 * does not exist, and rewires dangling row IDs onto the parent card port so minor blemishes never
 * discard a full investigation.
 */
export function normaliseGraph(raw: RcaGraph): RcaGraph {
  const seen = new Set<string>();
  const nodes: CardNode[] = [];
  const rowIdsByNode = new Map<string, Set<string>>();

  for (const node of raw.nodes) {
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    const rowSeen = new Set<string>();
    const rows: CardRow[] = [];
    for (const row of node.rows) {
      if (rowSeen.has(row.id)) continue;
      rowSeen.add(row.id);
      rows.push(row);
    }
    rowIdsByNode.set(node.id, rowSeen);
    nodes.push({ ...node, rows });
  }

  const edgeSeen = new Set<string>();
  const edges: CardEdge[] = [];
  for (const edge of raw.edges) {
    if (!seen.has(edge.fromNode) || !seen.has(edge.toNode)) continue;
    if (edge.fromNode === edge.toNode) continue;
    const key = edge.id || `${edge.fromNode}->${edge.toNode}`;
    if (edgeSeen.has(key)) continue;
    edgeSeen.add(key);

    const fromRows = rowIdsByNode.get(edge.fromNode);
    const toRows = rowIdsByNode.get(edge.toNode);
    edges.push({
      ...edge,
      id: key,
      fromRow: edge.fromRow && fromRows?.has(edge.fromRow) ? edge.fromRow : undefined,
      toRow: edge.toRow && toRows?.has(edge.toRow) ? edge.toRow : undefined,
    });
  }

  return { nodes, edges };
}

export function validateGraph(graph: RcaGraph | null | undefined): { ok: true } | { ok: false; error: string } {
  if (!graph || !graph.nodes?.length) return { ok: false, error: "Graph has no nodes." };
  const ids = new Set<string>();
  for (const n of graph.nodes) {
    if (!n.id || !n.title?.trim()) return { ok: false, error: "Every card node needs an id and title." };
    if (ids.has(n.id)) return { ok: false, error: `Duplicate card node id: ${n.id}.` };
    ids.add(n.id);
  }
  for (const e of graph.edges) {
    if (!ids.has(e.fromNode) || !ids.has(e.toNode)) {
      return { ok: false, error: `Edge ${e.id} points to a missing node.` };
    }
  }
  return { ok: true };
}

/** Converts a legacy linear TreeNode + draft fields into an interactive node-of-cards graph. */
export function graphFromLegacyTree(
  root: TreeNode | null | undefined,
  meta?: { cause?: string | null; action?: string; actionOwner?: string; problem?: string },
): RcaGraph {
  if (!root?.stage) return { nodes: [], edges: [] }; // the column defaults to {}
  const flat: TreeNode[] = [];
  const walk = (n: TreeNode) => {
    flat.push(n);
    for (const c of n.children ?? []) walk(c);
  };
  walk(root);

  const nodes: CardNode[] = flat.map((n, i) => {
    const isBreak = Boolean(n.cause);
    const stageLabel = HANDOFF_LABEL[n.stage as keyof typeof HANDOFF_LABEL] ?? n.stage.replace(/_/g, " ");
    const badge = isBreak
      ? { label: CAUSE_LABEL[n.cause as keyof typeof CAUSE_LABEL] ?? n.cause ?? "Break point", tone: "urgent" as const }
      : n.state === "late" || n.state === "no_owner"
        ? { label: n.state === "late" ? "High risk: Late" : "No owner", tone: "high_risk" as const }
        : n.state === "ok"
          ? { label: "Verified", tone: "verified" as const }
          : { label: n.state.replace(/_/g, " "), tone: "neutral" as const };

    return {
      id: n.id,
      column: Math.min(i, 4),
      kind: isBreak ? "cause" : "handoff",
      typeLabel: "HANDOFF",
      title: stageLabel,
      badge,
      stage: n.stage,
      owner: n.owner ?? null,
      ref: n.ref,
      rows: [
        { id: `${n.id}-finding`, label: "Finding", value: n.label, tone: isBreak ? "bad" : n.state === "ok" ? "ok" : "warn" },
        ...(n.owner ? [{ id: `${n.id}-owner`, label: "Owner", value: n.owner, tone: "neutral" as const }] : []),
      ],
    };
  });

  const edges: CardEdge[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const targetIsBreak = Boolean(flat[i + 1]?.cause);
    edges.push({
      id: `e-${nodes[i].id}-${nodes[i + 1].id}`,
      fromNode: nodes[i].id,
      toNode: nodes[i + 1].id,
      tone: targetIsBreak ? "break" : "normal",
    });
  }

  if (meta?.action) {
    const last = nodes[nodes.length - 1];
    nodes.push({
      id: "action-card",
      column: Math.min(nodes.length, 4),
      kind: "action",
      typeLabel: "ACTION",
      title: meta.actionOwner || "Next step",
      badge: { label: "Action", tone: "verified" },
      rows: [{ id: "action-what", label: "Fix", value: meta.action, tone: "ok" }],
    });
    if (last) {
      edges.push({ id: "e-to-action", fromNode: last.id, toNode: "action-card", tone: "support" });
    }
  }

  return normaliseGraph({ nodes, edges });
}
