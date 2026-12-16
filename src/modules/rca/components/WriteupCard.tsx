"use client";
// Final RCA output card: named facts, write-up, action, top-to-bottom flowchart, folded timeline,
// and compact Confirm RCA bar with an optional classification edit drawer.
import { Fragment, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, FileText, Mail, Phone, SlidersHorizontal } from "lucide-react";
import { Button, buttonClass } from "@/core/ui/Button";
import { BREAK_POINT_LABEL, CAUSE_LABEL, JOURNEY_LABEL, OUTCOME_LABEL, PATTERN_LABEL, SOURCE_LABEL } from "../framework";
import { NodeGraph } from "./NodeGraph";
import { Record as RecordEditor } from "./Record";
import { LinkButton, RichText } from "./RichText";
import type { Draft, TimelineItem } from "./types";
import type { RcaGraph } from "../graph";
import type { FoundView } from "../found";

const DUE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dueDate = (value: string) => (Number.isNaN(Date.parse(value)) ? value : DUE.format(new Date(value)));

const CONTACT_LABEL = { phone: "Phone", email: "Email", user_id: "User ID" };

/** The customer's contact and the sources behind the RCA, one click away. */
function FoundData({ found }: { found: FoundView }) {
  if (!found.name && !found.contacts.length && !found.links.length) return null;
  return (
    <section className="rounded-[14px] border border-line px-3.5 py-3 text-[13px]">
      <h4 className="font-semibold text-ink">Found for this case</h4>
      <dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1">
        {found.name && (
          <>
            <dt className="text-ink-3">Customer</dt>
            <dd className="break-words text-ink">{found.name}</dd>
          </>
        )}
        {found.contacts.map((c) => (
          <Fragment key={c.value}>
            <dt className="text-ink-3">{CONTACT_LABEL[c.kind]}</dt>
            <dd className="break-all text-ink">
              {c.kind === "user_id" ? c.value : (
                <a className={buttonClass("secondary", "max-w-full", "sm")} href={c.kind === "phone" ? `tel:+91${c.value}` : `mailto:${c.value}`}>
                  {c.kind === "phone" ? <Phone aria-hidden className="size-3.5 shrink-0" /> : <Mail aria-hidden className="size-3.5 shrink-0" />}
                  <span className="min-w-0 break-all">{c.value}</span>
                </a>
              )}
              <span className="ml-2 text-[12px] text-ink-3">from {c.from}</span>
            </dd>
          </Fragment>
        ))}
      </dl>
      {!found.contacts.some((c) => c.kind !== "user_id") && <p className="mt-1 text-[12px] text-ink-3">No phone number or email to show.</p>}
      {found.links.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-line pt-2">
          {found.links.map((l) => (
            <li key={l.url} className="text-ink-2">
              <LinkButton href={l.url} label={l.kind === "robylon" ? `Robylon chat #${l.url.split("/").pop()}` : "Slack thread"} />{" "}
              {l.note}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function WriteupCard({
  caseId,
  confidence,
  confidenceReason,
  writeup,
  draft,
  graph,
  timeline,
  found,
  confirmed,
  onAskNode,
  onSaveCase,
  onConfirmCase,
}: {
  caseId: number;
  confidence: string;
  confidenceReason: string;
  writeup: string;
  draft: Draft;
  graph: RcaGraph;
  timeline: TimelineItem[];
  found?: FoundView;
  confirmed?: boolean;
  onAskNode?: (prompt: string) => void;
  onSaveCase?: (caseId: number, patch: Draft) => Promise<boolean>;
  onConfirmCase?: (caseId: number, patch: Draft) => Promise<boolean>;
}) {
  const [localDraft, setLocalDraft] = useState<Draft>(draft);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [isConfirmed, setIsConfirmed] = useState(Boolean(confirmed));

  const save = async (confirm: boolean) => {
    setSaving(true);
    try {
      const ok = confirm
        ? await onConfirmCase?.(caseId, localDraft)
        : await onSaveCase?.(caseId, localDraft);
      if (ok) {
        setSavedFlag(true);
        if (confirm) setIsConfirmed(true);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 space-y-4 rounded-[14px] border border-line bg-surface p-4 md:p-5">
      {/* What it was, each value named */}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-line pb-3 text-[13px] md:grid-cols-3">
        {[
          ["Journey", JOURNEY_LABEL[localDraft.journey as keyof typeof JOURNEY_LABEL] ?? localDraft.journey],
          ["Broke at", BREAK_POINT_LABEL[localDraft.breakPoint as keyof typeof BREAK_POINT_LABEL] ?? localDraft.breakPoint],
          ["Cause", CAUSE_LABEL[localDraft.cause as keyof typeof CAUSE_LABEL] ?? localDraft.cause],
          ["Outcome", OUTCOME_LABEL[localDraft.outcome as keyof typeof OUTCOME_LABEL] ?? localDraft.outcome],
          ["Pattern", localDraft.patternTags.map((p) => PATTERN_LABEL[p as keyof typeof PATTERN_LABEL] ?? p).join(", ") || "None"],
          ["Confidence", confidence.charAt(0).toUpperCase() + confidence.slice(1)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-3">{label}</dt>
            <dd className="font-medium text-ink">{value}</dd>
          </div>
        ))}
        {confidenceReason && <p className="col-span-full text-[12px] text-ink-2">Why this confidence: {confidenceReason}</p>}
      </dl>

      {/* Write-up */}
      <RichText text={writeup || localDraft.problem} />

      {/* Next action */}
      {localDraft.action && (
        <section className="rounded-[14px] border border-brand-100 bg-brand-50/40 px-3.5 py-3">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-brand-700">Action & Owner</h4>
          <p className="mt-1 text-[14px] leading-6 text-ink">{localDraft.action}</p>
          {(localDraft.actionOwner || localDraft.actionDue) && (
            <p className="mt-1 text-[12px] font-medium text-ink-2">
              {[localDraft.actionOwner && `Owner: ${localDraft.actionOwner}`, localDraft.actionDue && `Due: ${dueDate(localDraft.actionDue)}`].filter(Boolean).join(" · ")}
            </p>
          )}
        </section>
      )}

      {found && <FoundData found={found} />}

      {/* Interactive Node-of-Cards Graph */}
      {graph.nodes.length > 0 && (
        <section>
          <h4 className="mb-2 text-[13px] font-semibold text-ink">How it happened</h4>
          <NodeGraph graph={graph} onAskNode={onAskNode} />
        </section>
      )}

      {/* Dated timeline */}
      {timeline.length > 0 && (
        <details className="rounded-[14px] border border-line bg-sunken/50 px-3.5 py-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-ink">Timeline (IST), {timeline.length} events</summary>
          <ol className="mt-2 space-y-1.5">
            {timeline.map((t, i) => {
              const href = /^https?:\/\//i.test(t.ref)
                ? t.ref
                : /^\d{5,8}$/.test(t.ref.replace(/[^\d]/g, "")) && /robylon/i.test(t.source + t.ref)
                  ? `https://app.robylon.ai/unified-inbox/share/${t.ref.replace(/[^\d]/g, "")}`
                  : "";
              return (
                <li key={i} className="grid grid-cols-[96px_minmax(0,1fr)] gap-3 text-[13px] leading-5">
                  <span className="truncate font-mono text-[12px] text-ink-3">{t.at}</span>
                  <span className="min-w-0 text-ink">
                    {t.what}
                    {href && (
                      <LinkButton
                        href={href}
                        label={SOURCE_LABEL[t.source as keyof typeof SOURCE_LABEL] ?? t.source}
                      />
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </details>
      )}

      {/* Confirm & optional edit drawer */}
      {(onSaveCase || onConfirmCase) && (
        <div className="border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              disabled={saving || isConfirmed}
              onClick={() => void save(true)}
              size="sm"
            >
              <CheckCircle2 className="size-4" />
              {isConfirmed ? "Confirmed" : "Confirm RCA"}
            </Button>
            <Button
              disabled={saving}
              onClick={() => setEditing((e) => !e)}
              size="sm"
            >
              <SlidersHorizontal className="size-3.5" />
              Edit classification
              <ChevronDown className={`size-3.5 transition-transform ${editing ? "rotate-180" : ""}`} />
            </Button>
            <Link href={`/rca/${caseId}`} className={buttonClass("secondary", "ml-auto", "sm")}>
              <FileText aria-hidden className="size-3.5" /> Open saved record #{caseId}
            </Link>
            {savedFlag && !isConfirmed && <span className="text-[12px] text-ink-3">Saved</span>}
          </div>

          {editing && (
            <div className="mt-3 rounded-[14px] border border-line bg-canvas p-4">
              <RecordEditor
                draft={localDraft}
                onChange={(patch) => {
                  setLocalDraft((d) => ({ ...d, ...patch }));
                  setSavedFlag(false);
                }}
              />
              <div className="mt-3 flex justify-end">
                <Button disabled={saving} onClick={() => void save(false)} size="sm">
                  Save changes
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
