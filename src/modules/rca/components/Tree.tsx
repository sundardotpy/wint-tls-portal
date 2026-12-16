"use client";
// The cause tree: the handoffs as a chain, the break marked, the cause attached to it.
import { CAUSE_LABEL, HANDOFF_LABEL, TREE_STATE_LABEL } from "@/modules/rca/framework";
import { Tag, type TagKind } from "@/core/ui/Tag";
import type { TreeNode } from "./types";

const STATE_KIND: Record<string, TagKind> = {
  ok: "edited", late: "warn", wrong: "leave", no_owner: "warn", not_happened: "leave", unknown: "neutral",
};

const flat = (node: TreeNode): TreeNode[] => [node, ...(node.children ?? []).flatMap(flat)];

/** The chain of handoffs, with the break point on it. */
export function CauseTree({ node }: { node: TreeNode }) {
  const nodes = flat(node);
  return (
    <ol className="relative">
      {nodes.map((n, i) => {
        const isBreak = Boolean(n.cause);
        // A stage the agent could not name shows the team that held it, not the word "unknown".
        const stage = n.stage === "unknown"
          ? (n.owner ?? "Handoff")
          : HANDOFF_LABEL[n.stage as keyof typeof HANDOFF_LABEL] ?? n.stage;
        return (
          <li key={n.id} className="relative pb-2 pl-7 last:pb-0">
            {i < nodes.length - 1 && (
              <span aria-hidden className="absolute bottom-0 left-[11px] top-7 w-px bg-line" />
            )}
            <span
              aria-hidden
              className={`absolute left-[7px] top-[15px] size-2.5 rounded-full border-2 border-surface ${
                isBreak ? "bg-leave" : n.state === "ok" ? "bg-brand-500" : "bg-line-strong"
              }`}
            />
            <div
              className={`rounded-[14px] border px-3 py-2.5 transition-[transform,border-color,background-color] duration-150 ease-out hover:-translate-y-0.5 ${
                isBreak ? "border-leave/40 bg-leave-bg/40" : "border-line bg-surface hover:border-line-strong"
              }`}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[13px] font-medium text-ink-2">{stage}</span>
                <Tag kind={STATE_KIND[n.state] ?? "neutral"}>{TREE_STATE_LABEL[n.state as keyof typeof TREE_STATE_LABEL] ?? n.state}</Tag>
                {isBreak && <Tag kind="leave">{CAUSE_LABEL[n.cause as keyof typeof CAUSE_LABEL] ?? n.cause}</Tag>}
                {n.owner && stage !== n.owner && <span className="text-[13px] text-ink-3">{n.owner}</span>}
              </div>
              <p className="mt-1 text-[15px] leading-6 text-ink">{n.label}</p>
              {n.ref && (
                <a
                  href={n.ref}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block text-[13px] text-brand-700 underline decoration-brand-700/30 underline-offset-2 transition-colors duration-150 hover:decoration-brand-700"
                >
                  Open the source
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
