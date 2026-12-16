"use client";
// Evidence the TL brings from a channel the connectors cannot reach: a Finder export, an email, a call note, a screenshot link.
import { useState } from "react";
import { Button } from "@/core/ui/Button";
import { Tag } from "@/core/ui/Tag";

export type Evidence = {
  id: number;
  kind: string;
  title: string;
  body: string;
  ref: string | null;
  addedBy: string;
  createdAt: string;
};

const KINDS = ["note", "text", "link", "file"];

export function EvidencePanel({
  sessionId,
  evidence,
  onAttached,
}: {
  sessionId: number | null;
  evidence: Evidence[];
  onAttached: (sessionId: number, item: Evidence) => void;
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
        id: answer.id,
        kind,
        title,
        body,
        ref: ref || null,
        addedBy: "you",
        createdAt: new Date().toISOString(),
      });
      setTitle("");
      setBody("");
      setRef("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 border-t border-line pt-4">
      <div className="flex items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-2">Evidence the agent cannot fetch</h3>
        <span className="text-[11px] text-ink-2">Finder export, email, call note, screenshot link</span>
      </div>
      {evidence.length > 0 && (
        <ul className="mt-2 space-y-1">
          {evidence.map((e) => (
            <li key={e.id} className="flex items-center gap-2 text-xs">
              <Tag kind="neutral">{e.kind}</Tag>
              <span className="truncate">{e.title || e.body.slice(0, 60)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 grid gap-2">
        <div className="flex gap-2">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="min-h-9 rounded-[10px] border border-line bg-canvas px-2 text-xs outline-none focus-visible:border-brand-600"
          >
            {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What is it?"
            className="min-h-9 flex-1 rounded-[10px] border border-line bg-canvas px-2.5 text-sm outline-none focus-visible:border-brand-600"
          />
        </div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={2}
          placeholder="Paste it here, or add a link below"
          className="rounded-[10px] border border-line bg-canvas px-2.5 py-2 text-sm outline-none focus-visible:border-brand-600"
        />
        <div className="flex gap-2">
          <input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder="Link to it (optional)"
            className="min-h-9 flex-1 rounded-[10px] border border-line bg-canvas px-2.5 text-sm outline-none focus-visible:border-brand-600"
          />
          <Button onClick={() => void attach()} disabled={busy || (!body.trim() && !ref.trim())}>Attach</Button>
        </div>
        {error && <p className="text-xs text-leave">{error}</p>}
        <p className="text-[11px] text-ink-2">
          Stored masked: only the last four of a phone or account number is kept, and no token is. Attached evidence is
          read on the next run of the agent for this session.
        </p>
      </div>
    </div>
  );
}
