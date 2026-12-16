"use client";
// The cause tree: the handoffs as a chain, the break marked, the cause attached to it.
import { CAUSE_LABEL, HANDOFF_LABEL, TREE_STATE_LABEL } from "@/modules/rca/framework";
import { Tag, type TagKind } from "@/core/ui/Tag";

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

const STATE_KIND: Record<string, TagKind> = {
  ok: "edited", late: "warn", wrong: "leave", no_owner: "warn", not_happened: "leave", unknown: "neutral",
};

function Node({ node, depth }: { node: TreeNode; depth: number }) {
  const isBreak = Boolean(node.cause);
  return (
    <li>
      <div className={`rounded-[14px] border p-3 ${isBreak ? "border-leave bg-leave-bg/40" : "border-line bg-surface"}`} style={{ marginLeft: depth * 14 }}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-2">
            {HANDOFF_LABEL[node.stage as keyof typeof HANDOFF_LABEL] ?? node.stage}
          </span>
          <Tag kind={STATE_KIND[node.state] ?? "neutral"}>{TREE_STATE_LABEL[node.state as keyof typeof TREE_STATE_LABEL] ?? node.state}</Tag>
          {node.cause && <Tag kind="leave">{CAUSE_LABEL[node.cause as keyof typeof CAUSE_LABEL] ?? node.cause}</Tag>}
          {node.owner && <span className="text-[11px] text-ink-2">{node.owner}</span>}
        </div>
        <p className="mt-1.5 text-sm">{node.label}</p>
        {node.ref && (
          <a href={node.ref} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[11px] text-brand-700 underline">
            source
          </a>
        )}
      </div>
      {node.children?.length ? (
        <ul className="mt-2 space-y-2">
          {node.children.map((child) => <Node key={child.id} node={child} depth={depth + 1} />)}
        </ul>
      ) : null}
    </li>
  );
}

export function CauseTree({ node }: { node: TreeNode }) {
  return (
    <ul className="space-y-2">
      <Node node={node} depth={0} />
    </ul>
  );
}
