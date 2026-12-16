"use client";
// The RCA workspace: the conversation on one side, the analysis on the other.
import { useState } from "react";
import { Chat } from "./Chat";
import { Analysis } from "./Analysis";
import { EvidenceChips, EvidencePanel } from "./Evidence";
import { toolName } from "./Activity";
import type { Draft, Evidence, Line } from "./types";

const EDITABLE = [
  "problem", "expected", "actual", "breakPoint", "breakReason", "cause", "escalationTrigger",
  "action", "actionOwner", "actionDue", "outcome", "confidence",
] as const;

export function Workspace() {
  const [lines, setLines] = useState<Line[]>([]);
  const [value, setValue] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [caseId, setCaseId] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [evidence, setEvidence] = useState<Evidence[]>([]);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const last = [...lines].reverse().find((l) => l.role === "tool");
  const phase = !last ? "Working on the case" : last.status === "ok" ? `Reading ${toolName(last.tool ?? "")}` : `Trying ${toolName(last.tool ?? "")}`;

  const send = async () => {
    const message = value.trim();
    if (!message || busy) return;
    setValue("");
    setBusy(true);
    setError(null);
    setSaved(false);
    setLines((l) => [...l, { id: Date.now(), role: "user", body: message }]);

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
      let n = 0;
      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buffer += decoder.decode(chunk, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const event = JSON.parse(line.slice(5).trim()) as { type: string; [k: string]: unknown };
          if (event.type === "tool") {
            setLines((l) => [...l, {
              id: ++n, role: "tool", tool: String(event.tool), status: String(event.status),
              error: event.error ? String(event.error) : undefined,
            }]);
          } else if (event.type === "agent") {
            setLines((l) => [...l, {
              id: ++n, role: "agent", body: String(event.body),
              timeline: (event.timeline as Line["timeline"]) ?? undefined,
              action: (event.action as Line["action"]) ?? null,
            }]);
          } else if (event.type === "draft") {
            setDraft(event.draft as Draft);
            setCaseId(typeof event.caseId === "number" ? event.caseId : null);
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

  const persist = async (action: "save" | "confirm") => {
    if (!caseId || !draft) return;
    const fields: Record<string, unknown> = {};
    for (const key of EDITABLE) fields[key] = (draft as unknown as Record<string, unknown>)[key] ?? "";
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
    if (action === "confirm") setLines((l) => [...l, { id: Date.now(), role: "agent", body: "The record is confirmed. It now counts towards the monthly pattern review." }]);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px]">
      <section className="flex min-h-[560px] min-w-0 flex-col overflow-hidden rounded-[18px] border border-line bg-surface lg:h-[calc(100dvh-230px)]">
        <header className="flex items-center gap-3 border-b border-line px-4 py-3 md:px-5">
          <h2 className="shrink-0 text-sm font-semibold text-ink">New analysis</h2>
          {draft && (
            <span className="min-w-0 truncate text-[13px] text-ink-3">
              {draft.journey.replace(/_/g, " ")} · {draft.cause.replace(/_/g, " ")}
            </span>
          )}
        </header>
        <Chat
          lines={lines}
          busy={busy}
          phase={phase}
          error={error}
          value={value}
          onChange={setValue}
          onSend={() => void send()}
          onOpenEvidence={() => setEvidenceOpen((o) => !o)}
          evidence={evidence}
          onRemoveEvidence={(id) => setEvidence((e) => e.filter((x) => x.id !== id))}
        >
          {evidenceOpen && (
            <EvidencePanel
              sessionId={sessionId}
              onAttached={(id, item) => {
                setSessionId(id);
                setEvidence((e) => [...e, item]);
              }}
              onClose={() => setEvidenceOpen(false)}
            />
          )}
          <EvidenceChips evidence={evidence} onRemove={(id) => setEvidence((e) => e.filter((x) => x.id !== id))} />
        </Chat>
      </section>

      <Analysis
        draft={draft}
        caseId={caseId}
        saved={saved}
        onChange={(patch) => {
          setDraft((d) => (d ? ({ ...d, ...patch } as Draft) : d));
          setSaved(false);
        }}
        onSave={() => void persist("save")}
        onConfirm={() => void persist("confirm")}
      />
    </div>
  );
}
