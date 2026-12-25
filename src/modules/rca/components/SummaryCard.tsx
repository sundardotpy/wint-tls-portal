"use client";
// The answer: what happened, what went wrong, what to do next.
import { useState } from "react";
import { Check, CheckCheck, Copy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/core/ui/copy";
import { summaryText } from "../summary";
import { DataCheck } from "./DataCheck";
import { Cited, LinkButton } from "./RichText";
import type { SummaryLine } from "./types";

const CONFIDENCE = { high: "bg-brand-50 text-brand-700", medium: "bg-extra-bg text-extra", low: "bg-leave-bg text-leave" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h3 className="mb-2 text-sm font-semibold">{title}</h3>{children}</section>;
}

export function SummaryCard({ line: { caseId, summary: s, found }, latest, busy, confirmed, onResult, onConfirmed }: {
  line: SummaryLine; latest: boolean; busy: boolean; confirmed: boolean; onResult: (text: string) => void; onConfirmed: () => void;
}) {
  const { copied, copy } = useCopy();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setSaving(true);
    setError("");
    const r = await fetch("/api/rca/case", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ caseId }) }).catch(() => null);
    setSaving(false);
    if (r?.ok) onConfirmed();
    else setError("That was not saved. Try again.");
  };

  return (
    <article className="space-y-6 text-[15px] leading-6">
      <header className="space-y-2">
        <h2 className="text-lg font-semibold leading-7">{s.verdict}</h2>
        <Badge className={CONFIDENCE[s.confidence]}>{s.confidence} confidence</Badge>
      </header>
      <Section title="What happened">
        <ol>
          {s.whatHappened.map((h, i) => (
            <li key={i} className="relative pb-3.5 pl-5 last:pb-0 before:absolute before:top-2 before:left-0 before:size-2 before:rounded-full before:bg-line-strong not-last:after:absolute not-last:after:top-5 not-last:after:bottom-[-4px] not-last:after:left-[3.5px] not-last:after:w-px not-last:after:bg-line-strong">
              <span className="block text-[13px] text-ink-2">{h.at || "No time given"}</span>
              {h.what}{h.ref && h.ref !== s.whatHappened[i - 1]?.ref && <> <LinkButton href={h.ref} /></>}
            </li>
          ))}
        </ol>
      </Section>
      {s.whatWentWrong.length > 0 && (
        <Section title="What went wrong">
          <ul className="list-disc space-y-1.5 pl-5 marker:text-leave">{s.whatWentWrong.map((w, i) => <li key={i}><Cited text={w} citations={s.citations} /></li>)}</ul>
        </Section>
      )}
      {s.nextSteps.length > 0 && (
        <Section title="Next steps">
          <ol className="divide-y rounded-xl border bg-card shadow-card">
            {s.nextSteps.map((n, i) => (
              <li key={i} className="grid gap-x-4 px-4 py-3 sm:grid-cols-[110px_minmax(0,1fr)]">
                <span className="text-[13px] font-semibold text-brand-700 sm:leading-6">{n.owner || "Owner not clear"}</span>
                <span><Cited text={n.step} citations={s.citations} /></span>
              </li>
            ))}
          </ol>
        </Section>
      )}
      {s.stillUnclear && <Section title="Still unclear"><p className="text-ink-2"><Cited text={s.stillUnclear} citations={s.citations} /></p></Section>}
      {s.dataCheck && <DataCheck check={s.dataCheck} disabled={busy} onResult={latest && !confirmed ? onResult : undefined} />}
      {found && (found.contacts.length > 0 || found.links.length > 0) && (
        <Section title="Customer and sources">
          {(found.name || found.contacts.length > 0) && <p className="mb-2">{[found.name, ...found.contacts.map((c) => c.value)].filter(Boolean).join(" · ")}</p>}
          <div className="flex flex-wrap gap-1.5">{found.links.map((l) => <LinkButton key={l.url} href={l.url} />)}</div>
        </Section>
      )}
      <footer className="flex flex-wrap items-center gap-2">
        {latest && (confirmed
          ? <p className="mr-1 flex items-center gap-1.5 text-sm font-medium text-brand-700"><CheckCheck aria-hidden className="size-4" />Confirmed</p>
          : <Button disabled={busy || saving} onClick={() => void confirm()} title="Saves the record and removes the customer's contact details from it">{saving ? "Saving…" : "Confirm RCA"}</Button>)}
        <Button variant="quiet" onClick={() => void copy(summaryText(s))}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy for Slack"}</Button>
        {error && <p role="alert" className="text-sm text-leave">{error}</p>}
      </footer>
    </article>
  );
}
