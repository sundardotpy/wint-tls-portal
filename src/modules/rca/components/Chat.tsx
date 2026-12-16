"use client";
// The RCA chat: type a phone number, a Robylon chat link or a Slack thread link, and watch the agent work.
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/core/ui/Button";
import { Tag } from "@/core/ui/Tag";
import { CAUSE_LABEL, HANDOFF_LABEL, OUTCOME_LABEL, PATTERN_LABEL } from "@/modules/rca/framework";
import { CauseTree, type TreeNode } from "./Tree";
import { EvidencePanel, type Evidence } from "./Evidence";

type Draft = {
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

type Line = { role: "tl" | "agent" | "tool"; body: string; tool?: string; status?: string; error?: string };

const FIELDS = ["problem", "expected", "actual", "breakReason", "escalationTrigger", "action", "actionOwner", "actionDue"] as const;

export function Chat() {
  const [text, setText] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [caseId, setCaseId] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const send = async () => {
    const message = text.trim();
    if (!message || busy) return;
    setText("");
    setBusy(true);
    setError(null);
    setSaved(false);
    setLines((l) => [...l, { role: "tl", body: message }]);

    try {
      const res = await fetch("/api/rca/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: message, sessionId }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `The request failed (${res.status}).`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const event = JSON.parse(line.slice(5).trim()) as { type: string; [k: string]: unknown };
          if (event.type === "tool") {
            setLines((l) => [...l, { role: "tool", body: String(event.error ?? ""), tool: String(event.tool), status: String(event.status) }]);
          } else if (event.type === "draft") {
            setDraft(event.draft as Draft);
            setCaseId(typeof event.caseId === "number" ? event.caseId : null);
            setLines((l) => [...l, { role: "agent", body: "Drafted the record. Check it, then save or confirm." }]);
          } else if (event.type === "done" && typeof event.sessionId === "number") {
            setSessionId(event.sessionId);
          } else if (event.type === "error") {
            setError(String(event.message));
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async (action: "save" | "confirm") => {
    if (!caseId) return;
    const fields: Record<string, unknown> = {};
    for (const key of FIELDS) fields[key] = (draft as unknown as Record<string, unknown>)?.[key] ?? "";
    const res = await fetch("/api/rca/case", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ caseId, action, fields }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(body?.error ?? "The record was not saved.");
      return;
    }
    setSaved(true);
    if (action === "confirm") setLines((l) => [...l, { role: "agent", body: "Record confirmed." }]);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="flex min-h-[420px] flex-col rounded-[18px] border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">New analysis</h2>
        <ul className="mt-3 flex-1 space-y-2 overflow-y-auto">
          {lines.map((line, i) => (
            <li key={i} className="text-sm">
              {line.role === "tl" && <p className="font-semibold">{line.body}</p>}
              {line.role === "agent" && <p className="text-ink-2">{line.body}</p>}
              {line.role === "tool" && (
                <p className="flex items-center gap-2 text-xs text-ink-2">
                  <span className="font-mono">{line.tool}</span>
                  <Tag kind={line.status === "ok" ? "edited" : line.status === "empty" ? "neutral" : "leave"}>{line.status}</Tag>
                  {line.error && <span>{line.error}</span>}
                </p>
              )}
            </li>
          ))}
          {busy && <li className="text-sm text-ink-2">Working…</li>}
        </ul>
        {error && <p className="mt-2 text-sm text-leave">{error}</p>}
        <div className="mt-3 flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
            placeholder="Phone number, Robylon chat link or Slack thread link…"
            className="min-h-10 flex-1 rounded-[14px] border border-line bg-canvas px-3 text-sm outline-none focus-visible:border-brand-600"
          />
          <Button variant="primary" onClick={() => void send()} disabled={busy || !text.trim()}>Send</Button>
        </div>
        <EvidencePanel
          sessionId={sessionId}
          evidence={evidence}
          onAttached={(id, item) => { setSessionId(id); setEvidence((e) => [...e, item]); }}
        />
      </section>

      <section className="space-y-4">
        <div className="rounded-[18px] border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Where it broke</h2>
          {draft ? (
            <div className="mt-3">
              <CauseTree node={draft.tree} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink-2">The cause tree appears here once the agent has drafted the record.</p>
          )}
        </div>

        {draft && (
          <div className="rounded-[18px] border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold">The record</h2>
              <Tag kind="neutral">{HANDOFF_LABEL[draft.breakPoint as keyof typeof HANDOFF_LABEL] ?? draft.breakPoint}</Tag>
              <Tag kind="leave">{CAUSE_LABEL[draft.cause as keyof typeof CAUSE_LABEL] ?? draft.cause}</Tag>
              <Tag kind="neutral">{OUTCOME_LABEL[draft.outcome as keyof typeof OUTCOME_LABEL] ?? draft.outcome}</Tag>
              {draft.patternTags.map((p) => <Tag key={p} kind="edited">{PATTERN_LABEL[p as keyof typeof PATTERN_LABEL] ?? p}</Tag>)}
            </div>
            <div className="mt-3 grid gap-2">
              {FIELDS.map((key) => (
                <label key={key} className="grid gap-1 text-[11px] font-semibold uppercase tracking-wide text-ink-2">
                  {key}
                  <input
                    value={String((draft as unknown as Record<string, unknown>)[key] ?? "")}
                    onChange={(e) => setDraft({ ...draft, [key]: e.target.value } as Draft)}
                    className="min-h-9 rounded-[10px] border border-line bg-canvas px-2.5 text-sm font-normal normal-case tracking-normal text-ink outline-none focus-visible:border-brand-600"
                  />
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={() => void save("save")}>Save record</Button>
              <Button variant="primary" onClick={() => void save("confirm")}>Confirm record</Button>
              {caseId && (
                <Link href={`/rca/${caseId}`} className="self-center text-sm text-brand-700 underline">
                  Open the saved record
                </Link>
              )}
              {saved && <span className="self-center text-xs text-ink-2">Saved.</span>}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
