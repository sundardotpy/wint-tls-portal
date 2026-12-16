// The shapes the conversation and the analysis panel share.

export type ToolRow = { tool: string; status: string; error?: string };

export type Line = {
  id: number;
  role: "user" | "agent" | "tool";
  body?: string;
  tool?: string;
  status?: string;
  error?: string;
  timeline?: { at: string; source: string; ref: string; what: string }[];
  action?: { what: string; owner: string; due: string | null } | null;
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
  timeline: { at: string; source: string; ref: string; what: string }[];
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
