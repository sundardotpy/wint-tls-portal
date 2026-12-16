"use client";
// The analysis side of the workspace: where the case broke, the record, and the sources it came from.
import Link from "next/link";
import { Button } from "@/core/ui/Button";
import { Tag } from "@/core/ui/Tag";
import {
  BREAK_POINT_LABEL, CAUSE_LABEL, JOURNEY_LABEL, OUTCOME_LABEL, PATTERN_LABEL, SOURCE_LABEL,
} from "@/modules/rca/framework";
import { CauseTree } from "./Tree";
import { Record } from "./Record";
import type { Draft } from "./types";

const STATUS_LABEL: Record<string, string> = { ok: "found", empty: "nothing", error: "failed" };

/** The source a row of the source list came from. */
function sourceName(source: string) {
  const key = source.toLowerCase();
  if (key.includes("robylon")) return "Robylon";
  if (key.includes("slack")) return "Slack";
  if (key.includes("kb") || key.includes("knowledge")) return "Knowledge base";
  return SOURCE_LABEL[key as keyof typeof SOURCE_LABEL] ?? source;
}

export function Analysis({
  draft,
  caseId,
  saved,
  onChange,
  onSave,
  onConfirm,
}: {
  draft: Draft | null;
  caseId: number | null;
  saved: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onSave: () => void;
  onConfirm: () => void;
}) {
  if (!draft) {
    return (
      <aside className="rounded-[18px] border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink">Where it broke</h2>
        <p className="mt-2 max-w-[46ch] text-[15px] leading-6 text-ink-2">
          The agent draws the chain of handoffs for the case and marks the first one that broke, with the cause
          attached to it. It appears here once the record is drafted.
        </p>
        <div className="mt-5">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">The chain it draws</p>
          <ol className="mt-2 space-y-1.5">
            {["Customer → bot", "Bot → agent", "Agent → internal team", "Internal team → issuer", "Back to customer"].map((s) => (
              <li key={s} className="flex items-center gap-2 text-[13px] text-ink-3">
                <span aria-hidden className="size-1.5 rounded-full bg-line-strong" />
                {s}
              </li>
            ))}
          </ol>
        </div>
      </aside>
    );
  }

  const breakLabel = BREAK_POINT_LABEL[draft.breakPoint as keyof typeof BREAK_POINT_LABEL] ?? draft.breakPoint;

  return (
    <aside className="min-w-0 space-y-5">
      <section className="min-w-0 rounded-[18px] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-ink">Where it broke</h2>
          <Tag kind="neutral">{JOURNEY_LABEL[draft.journey as keyof typeof JOURNEY_LABEL] ?? draft.journey}</Tag>
          <Tag kind="leave">{CAUSE_LABEL[draft.cause as keyof typeof CAUSE_LABEL] ?? draft.cause}</Tag>
          <Tag kind="neutral">{OUTCOME_LABEL[draft.outcome as keyof typeof OUTCOME_LABEL] ?? draft.outcome}</Tag>
        </div>
        <p className="mt-3 text-[15px] leading-6 text-ink">
          <span className="font-medium">Broke at {breakLabel}.</span> {draft.breakReason}
        </p>
        <div className="mt-4">
          <CauseTree node={draft.tree} />
        </div>
        {draft.patternTags.length > 0 && (
          <p className="mt-4 border-t border-line pt-3 text-[13px] text-ink-2">
            <span className="font-medium text-ink">It repeats: </span>
            {draft.patternTags.map((p) => PATTERN_LABEL[p as keyof typeof PATTERN_LABEL] ?? p).join(", ")}
          </p>
        )}
      </section>

      <section className="rounded-[18px] border border-line bg-surface p-5">
        <h2 className="pb-3 text-sm font-semibold text-ink">The record</h2>
        <Record draft={draft} onChange={onChange} />
      </section>

      {draft.sources.length > 0 && (
        <section className="rounded-[18px] border border-line bg-surface p-5">
          <h2 className="pb-3 text-sm font-semibold text-ink">Sources</h2>
          <ul className="space-y-1.5">
            {draft.sources.map((s, i) => (
              <li key={i} className="flex items-center gap-2 text-[14px]">
                <Tag kind={s.status === "ok" ? "edited" : s.status === "empty" ? "neutral" : "leave"}>
                  {STATUS_LABEL[s.status] ?? s.status}
                </Tag>
                <span className="shrink-0 text-ink-2">{sourceName(s.source)}</span>
                {s.note && <span className="min-w-0 flex-1 truncate text-[13px] text-ink-3">{s.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-[18px] border border-line bg-surface p-4">
        <Button onClick={onSave} disabled={!caseId}>Save the record</Button>
        <Button variant="primary" onClick={onConfirm} disabled={!caseId}>Confirm the record</Button>
        {caseId && (
          <Link href={`/rca/${caseId}`} className="text-[14px] text-brand-700 underline underline-offset-2 hover:decoration-brand-700">
            Open the saved record
          </Link>
        )}
        {saved && <span className="text-[13px] text-ink-3">Saved</span>}
      </div>
    </aside>
  );
}
