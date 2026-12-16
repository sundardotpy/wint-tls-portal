"use client";
// The causal map as a plain top-to-bottom flowchart: one numbered step per column, arrows downwards,
// every card readable without dragging or zooming.
import { ArrowDown, MessageSquare } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { LinkButton } from "./RichText";
import type { CardNode, NodeKind, RcaGraph } from "../graph";
import { HANDOFF_LABEL } from "../framework";

const STEP_TITLE: Record<NodeKind, string> = {
  symptom: "What happened",
  robylon: "What we checked",
  kb: "What we checked",
  slack: "What we checked",
  sql: "What we checked",
  handoff: "Where it broke",
  cause: "Why it broke",
  action: "What to do",
};

const BADGE_CLASS: Record<string, string> = {
  urgent: "border-leave/40 bg-leave-bg text-leave",
  high_risk: "border-extra/40 bg-extra-bg text-extra",
  verified: "border-brand-500/35 bg-brand-50 text-brand-700",
  gap: "border-extra/40 bg-extra-bg text-extra",
  neutral: "border-line bg-sunken text-ink-2",
};

// A symbol as well as a colour, so the meaning does not depend on seeing the colour.
const ROW_MARK = {
  ok: { mark: "✓", label: "OK", className: "text-brand-700" },
  warn: { mark: "!", label: "Warning", className: "text-extra" },
  bad: { mark: "✕", label: "Problem", className: "text-leave" },
  neutral: { mark: "•", label: "Note", className: "text-ink-3" },
};

/** A handoff id the model left in a title, spelled out. */
function humanizeTitle(title: string): string {
  for (const [k, label] of Object.entries(HANDOFF_LABEL)) {
    if (title.includes(k)) return title.replace(k, label);
  }
  return title;
}

const isBreak = (n: CardNode) => n.badge?.tone === "urgent" && (n.kind === "handoff" || n.kind === "cause");

export function NodeGraph({ graph, onAskNode }: { graph: RcaGraph; onAskNode?: (prompt: string) => void }) {
  if (!graph.nodes.length) return null;
  const columns = [...new Set(graph.nodes.map((n) => n.column))].sort((a, b) => a - b);

  return (
    <ol className="rounded-[14px] border border-line bg-canvas p-3 md:p-4">
      {columns.map((column, i) => {
        const nodes = graph.nodes.filter((n) => n.column === column);
        const broken = nodes.some(isBreak);
        return (
          <li key={column}>
            {i > 0 && <ArrowDown aria-hidden className={`mx-auto my-2 size-5 ${broken ? "text-leave" : "text-ink-3"}`} />}
            <h5 className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-ink">
              <span className="grid size-5 place-items-center rounded-full bg-ink text-[11px] text-surface">{i + 1}</span>
              {STEP_TITLE[nodes[0].kind]}
            </h5>
            <ul className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(260px,1fr))]">
              {nodes.map((node) => (
                <li
                  key={node.id}
                  className={`min-w-0 break-words rounded-[14px] border bg-surface p-3 ${isBreak(node) ? "border-2 border-leave" : "border-line"}`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{node.typeLabel}</p>
                    {node.badge && (
                      <span className={`ml-auto rounded-full border px-2 py-0.5 text-[11px] font-medium ${BADGE_CLASS[node.badge.tone]}`}>
                        {node.badge.label}
                      </span>
                    )}
                  </div>
                  <p className="text-[14px] font-semibold text-ink">{humanizeTitle(node.title)}</p>
                  {node.rows.length > 0 && (
                    <ul className="mt-1.5 space-y-1 text-[13px] leading-5">
                      {node.rows.map((row) => {
                        const tone = ROW_MARK[row.tone];
                        return (
                          <li key={row.id} className="flex gap-2">
                            <span role="img" aria-label={tone.label} className={`w-3 shrink-0 text-center font-bold ${tone.className}`}>{tone.mark}</span>
                            <span className="min-w-0 text-ink"><span className="text-ink-2">{row.label}:</span> {row.value}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {(node.owner || node.ref || onAskNode) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                      {node.owner && <span className="text-ink-2">Owner: {node.owner}</span>}
                      {node.ref && <LinkButton href={node.ref} label="Source" />}
                      {onAskNode && (
                        <Button
                          type="button"
                          onClick={() => onAskNode(`Tell me more about "${node.title}": `)}
                          size="sm"
                          className="ml-auto"
                        >
                          <MessageSquare aria-hidden className="size-3.5" /> Ask about this
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
