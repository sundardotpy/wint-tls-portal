"use client";
// Evidence the TL brings from a channel the connectors cannot reach: a Finder export, an email, a call note, a screenshot link.
import { useState } from "react";
import { Paperclip, X } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Tag } from "@/core/ui/Tag";
import type { Evidence } from "./types";

const KINDS = ["note", "text", "link", "file"];

export function EvidenceChips({ evidence, onRemove }: { evidence: Evidence[]; onRemove: (id: number) => void }) {
  if (!evidence.length) return null;
  return (
    <ul className="mb-2 flex flex-wrap gap-1.5">
      {evidence.map((e) => (
        <li key={e.id}>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pl-2 pr-1 text-[13px]">
            <Tag kind="neutral">{e.kind}</Tag>
            <span className="max-w-[220px] truncate">{e.title || e.body.slice(0, 40)}</span>
            <button
              type="button"
              onClick={() => onRemove(e.id)}
              aria-label={`Remove ${e.title || "evidence"}`}
              className="grid size-5 place-items-center rounded-full text-ink-3 transition-colors duration-150 hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-600"
            >
              <X aria-hidden className="size-3" />
            </button>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function EvidencePanel({
  sessionId,
  onAttached,
  onClose,
}: {
  sessionId: number | null;
  onAttached: (sessionId: number, item: Evidence) => void;
  onClose: () => void;
}) {
  const [kind, setKind] = useState("note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attach = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/rca/evidence", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId, kind, title, body, ref }),
      });
      const answer = (await res.json().catch(() => null)) as { id?: number; sessionId?: number; error?: string } | null;
      if (!res.ok || !answer?.id || !answer.sessionId) throw new Error(answer?.error ?? "The evidence was not attached.");
      onAttached(answer.sessionId, {
        id: answer.id, kind, title, body, ref: ref || null, addedBy: "you", createdAt: new Date().toISOString(),
      });
      setTitle("");
      setBody("");
      setRef("");
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-2 rounded-[14px] border border-line bg-sunken/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-ink-2">Evidence the agent cannot fetch</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the evidence panel"
          className="grid size-7 place-items-center rounded-full text-ink-3 transition-colors duration-150 hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-600"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div className="mt-2 grid gap-2">
        <div className="flex gap-2">
          <label className="sr-only" htmlFor="rca-evidence-kind">Kind of evidence</label>
          <select
            id="rca-evidence-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="min-h-11 rounded-[14px] border border-line bg-surface px-2.5 text-base md:text-sm outline-none transition-colors duration-150 focus-visible:border-brand-600"
          >
            {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <label className="sr-only" htmlFor="rca-evidence-title">What it is</label>
          <input
            id="rca-evidence-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What is it?"
            className="min-h-11 flex-1 rounded-[14px] border border-line bg-surface px-3 text-base md:text-sm outline-none transition-colors duration-150 focus-visible:border-brand-600"
          />
        </div>
        <label className="sr-only" htmlFor="rca-evidence-body">The evidence</label>
        <textarea
          id="rca-evidence-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={2}
          placeholder="Paste a Finder export, an email, a call summary"
          className="rounded-[14px] border border-line bg-surface px-3 py-2 text-base md:text-sm leading-6 outline-none transition-colors duration-150 focus-visible:border-brand-600"
        />
        <label className="sr-only" htmlFor="rca-evidence-ref">Link to the evidence</label>
        <input
          id="rca-evidence-ref"
          value={ref}
          onChange={(e) => setRef(e.target.value)}
          placeholder="Link to it (optional)"
          className="min-h-11 rounded-[14px] border border-line bg-surface px-3 text-base md:text-sm outline-none transition-colors duration-150 focus-visible:border-brand-600"
        />
        {error && <p className="text-[13px] text-leave">{error}</p>}
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-ink-3">Stored masked: last four of a phone or account number only, no tokens.</p>
          <Button onClick={() => void attach()} disabled={busy || (!body.trim() && !ref.trim())}>
            <Paperclip aria-hidden className="size-4" />
            Attach
          </Button>
        </div>
      </div>
    </div>
  );
}
