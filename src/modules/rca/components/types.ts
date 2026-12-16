// Shared UI types for the chat-first RCA workspace, controlled prompt cards, write-up, and interactive node-of-cards graph.
import type { FoundView } from "../found";
import type { RcaGraph } from "../graph";
import type { AskTlCardPayload, SqlCardPayload } from "../harness";

export type ToolRow = {
  id?: string;
  tool: string;
  label?: string;
  queryPreview?: string;
  status: "running" | "ok" | "empty" | "error";
  ref?: string;
  error?: string;
};

export type TimelineItem = { at: string; source: string; ref: string; what: string };

export type Line = {
  id: number | string;
  role: "user" | "agent" | "tool";
  body?: string;
  tool?: string;
  label?: string;
  queryPreview?: string;
  status?: "running" | "ok" | "empty" | "error";
  ref?: string;
  error?: string;
  promptCard?: AskTlCardPayload | SqlCardPayload;
  answered?: boolean;
  published?: {
    caseId: number;
    confidence: string;
    confidenceReason: string;
    writeup: string;
    draft: Draft;
    graph: RcaGraph;
    timeline: TimelineItem[];
    found?: FoundView;
  };
};

export type Draft = {
  journey: string;
  problem: string;
  expected: string;
  actual: string;
  breakPoint: string;
  breakReason: string;
  cause: string;
  escalationTrigger: string;
  action: string;
  actionOwner: string;
  actionDue: string | null;
  outcome: string;
  confidence: string;
  confidenceReason: string;
  patternTags: string[];
  timeline: TimelineItem[];
  tree: TreeNode;
  sources: { source: string; status: string; ref: string; note: string }[];
};

export type TreeNode = {
  id: string;
  stage: string;
  label: string;
  state: string;
  owner?: string | null;
  cause?: string;
  ref?: string;
  children?: TreeNode[];
};

export type Evidence = {
  id: number;
  kind: string;
  title: string;
  body: string;
  ref: string | null;
  addedBy: string;
  createdAt: string;
};

export type SessionSummary = {
  id: number;
  title: string;
  status: string;
  confidence: string | null;
  activeCaseId: number | null;
  updatedAt: string;
};
