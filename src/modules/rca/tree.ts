// The cause tree the agent drafts: the handoffs as a chain, the break marked, the cause attached to it.

import { CAUSES, type Cause, TREE_STAGES, TREE_STATES, type TreeState } from "./framework";

export type TreeNode = {
  id: string;
  stage: string;
  label: string;
  state: TreeState;
  owner?: string | null;
  cause?: Cause;
  ref?: string;
  children?: TreeNode[];
};

const STAGES = new Set<string>(TREE_STAGES);
const CAUSE_SET = new Set<string>(CAUSES);
const STATE_SET = new Set<string>(TREE_STATES);

export type TreeCheck = { ok: true } | { ok: false; error: string };

/**
 * Checks a drafted tree before it is stored: every node is on the list, every id is unique, and only one
 * node - the break point - carries a cause.
 */
export function validateTree(root: TreeNode | null | undefined): TreeCheck {
  if (!root) return { ok: false, error: "The tree has no root." };
  const ids = new Set<string>();
  const breaks: TreeNode[] = [];

  const walk = (node: TreeNode, path: string): string | null => {
    if (!node.id) return `A node on ${path} has no id.`;
    if (ids.has(node.id)) return `Two nodes share the id ${node.id}.`;
    ids.add(node.id);
    if (!STAGES.has(node.stage)) return `${node.id}: ${node.stage} is not a known stage.`;
    if (!STATE_SET.has(node.state)) return `${node.id}: ${node.state} is not a known state.`;
    if (!node.label?.trim()) return `${node.id}: the node has no label.`;
    if (node.cause) {
      if (!CAUSE_SET.has(node.cause)) return `${node.id}: ${node.cause} is not a known cause.`;
      breaks.push(node);
    }
    for (const child of node.children ?? []) {
      const error = walk(child, `${path} > ${node.id}`);
      if (error) return error;
    }
    return null;
  };

  const error = walk(root, "the tree");
  if (error) return { ok: false, error };
  if (breaks.length > 1) return { ok: false, error: "Two nodes carry a cause; only the break point may." };
  return { ok: true };
}

/** The node where the case broke, if the draft says where. */
export function breakNode(root: TreeNode | null | undefined): TreeNode | null {
  if (!root) return null;
  if (root.cause) return root;
  for (const child of root.children ?? []) {
    const found = breakNode(child);
    if (found) return found;
  }
  return null;
}

/** Every node in the tree, parents before children. */
export function flatten(root: TreeNode | null | undefined): TreeNode[] {
  if (!root) return [];
  return [root, ...(root.children ?? []).flatMap(flatten)];
}

/**
 * The tree with one cause on it. A model often marks the cause on more than one node; the break point keeps
 * it, the others lose it, and a record that names a cause but marks none puts it on the first node that did
 * not work.
 */
export function normaliseTree(root: TreeNode | null | undefined, cause?: Cause | null): TreeNode | null {
  if (!root) return null;
  const marked = flatten(root).filter((n) => n.cause);
  const preferred = marked.find((n) => cause && n.cause === cause) ?? marked[0] ?? null;

  const walk = (node: TreeNode): TreeNode => ({
    ...node,
    cause: node === preferred ? node.cause : undefined,
    children: node.children?.map(walk),
  });
  const out = walk(root);

  if (!preferred && cause) {
    const target = flatten(out).find((n) => n.state !== "ok" && n.stage !== "customer");
    if (target) target.cause = cause;
  }
  return out;
}
