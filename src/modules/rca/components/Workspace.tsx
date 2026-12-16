"use client";
// Chat-first RCA workspace: collapsible sessions sidebar + single-column SSE conversation.
import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { PanelLeft, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Tag } from "@/core/ui/Tag";
import { Chat } from "./Chat";
import { EvidenceChips, EvidencePanel } from "./Evidence";
import type { Draft, Evidence, Line, SessionSummary } from "./types";

const EDITABLE = [
  "problem", "expected", "actual", "breakPoint", "breakReason", "cause", "escalationTrigger",
  "action", "actionOwner", "actionDue", "outcome", "confidence",
] as const;

export function Workspace({
  initialSessions,
  initialSessionId,
  initialLines,
  initialEvidence,
  initialConfirmedCaseId,
}: {
  initialSessions: SessionSummary[];
  initialSessionId?: number | null;
  initialLines?: Line[];
  initialEvidence?: Evidence[];
  initialConfirmedCaseId?: number | null;
}) {
  const [sessions, setSessions] = useState<SessionSummary[]>(initialSessions);
  // null: shown on wide screens, closed on narrower ones, where it would squeeze the chat.
  const [sidebarOpen, setSidebarOpen] = useState<boolean | null>(null);
  const [sessionId, setSessionId] = useState<number | null>(initialSessionId ?? null);
  const [lines, setLines] = useState<Line[]>(initialLines ?? []);
  const [evidence, setEvidence] = useState<Evidence[]>(initialEvidence ?? []);
  const [confirmedCaseId, setConfirmedCaseId] = useState<number | null>(initialConfirmedCaseId ?? null);
  const [value, setValue] = useState("");
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<SessionSummary | null>(null);
  const [archiving, setArchiving] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const sessionIdRef = useRef<number | null>(initialSessionId ?? null);

  const setActiveSessionId = (id: number | null) => {
    sessionIdRef.current = id;
    setSessionId(id);
  };

  const refreshSessions = useCallback(async () => {
    try {
      const r = await fetch("/api/rca/sessions");
      if (r.ok) {
        const j = (await r.json()) as { sessions?: SessionSummary[] };
        if (j.sessions) setSessions(j.sessions);
      }
    } catch { /* ignore */ }
  }, []);

  const loadSession = async (id: number) => {
    if (busy) return;
    setError(null);
    const r = await fetch(`/api/rca/sessions/${id}`);
    if (!r.ok) return;
    const data = (await r.json()) as {
      session: SessionSummary;
      messages: {
        id: number;
        role: string;
        body: string;
        toolName: string | null;
        toolStatus: string | null;
        sourceRef: string | null;
        metadata: Record<string, unknown>;
      }[];
      evidence: Evidence[];
      activeCase: { id: number; confirmedAt: string | null } | null;
    };

    const hydrated: Line[] = [];
    for (const m of data.messages) {
      if (m.role === "tl") {
        hydrated.push({ id: m.id, role: "user", body: m.body });
      } else if (m.role === "tool") {
        const meta = m.metadata as { label?: string; queryPreview?: string; error?: string };
        hydrated.push({
          id: m.id,
          role: "tool",
          tool: m.toolName ?? "",
          label: meta.label,
          queryPreview: meta.queryPreview ?? m.body,
          status: (m.toolStatus as Line["status"]) ?? "ok",
          ref: m.sourceRef ?? undefined,
          error: meta.error,
        });
      } else if (m.role === "agent") {
        const meta = m.metadata as {
          kind?: string;
          card?: Line["promptCard"];
          caseId?: number;
          confidence?: string;
          confidenceReason?: string;
          writeup?: string;
          draft?: Draft;
          graph?: NonNullable<Line["published"]>["graph"];
          timeline?: NonNullable<Line["published"]>["timeline"];
          found?: NonNullable<Line["published"]>["found"];
        };
        if (meta.kind === "prompt_card" && meta.card) {
          hydrated.push({ id: m.id, role: "agent", body: m.body, promptCard: meta.card, answered: true });
        } else if (meta.kind === "rca_published" && meta.caseId && meta.draft && meta.graph) {
          hydrated.push({
            id: m.id,
            role: "agent",
            published: {
              caseId: meta.caseId,
              confidence: meta.confidence ?? "medium",
              confidenceReason: meta.confidenceReason ?? "",
              writeup: meta.writeup ?? m.body,
              draft: meta.draft,
              graph: meta.graph,
              timeline: meta.timeline ?? [],
              found: meta.found,
            },
          });
        } else {
          hydrated.push({ id: m.id, role: "agent", body: m.body });
        }
      }
    }

    // Re-enable last prompt card if it was the final turn in the session.
    const lastLine = hydrated[hydrated.length - 1];
    if (lastLine?.role === "agent" && lastLine.promptCard) {
      lastLine.answered = false;
    }

    setActiveSessionId(id);
    setLines(hydrated);
    setEvidence(data.evidence);
    setConfirmedCaseId(data.activeCase?.confirmedAt ? detailCaseId(data.activeCase) : null);
    window.history.replaceState(null, "", `/rca?session=${id}`);
  };

  const detailCaseId = (c: { id: number; confirmedAt: string | null } | null) => (c?.confirmedAt ? c.id : null);

  const startNew = () => {
    if (busy) return;
    setActiveSessionId(null);
    setLines([]);
    setEvidence([]);
    setConfirmedCaseId(null);
    setError(null);
    setValue("");
    window.history.replaceState(null, "", "/rca");
  };

  const archiveSession = async (id: number) => {
    await fetch(`/api/rca/sessions/${id}`, { method: "DELETE" });
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (sessionId === id) startNew();
  };

  const confirmArchive = async () => {
    if (!archiveTarget || archiving) return;
    setArchiving(true);
    try {
      await archiveSession(archiveTarget.id);
      setArchiveTarget(null);
    } finally {
      setArchiving(false);
    }
  };

  useEffect(() => () => abortRef.current?.abort(), []);

  const runTurn = async (payload: {
    text?: string;
    answer?: { kind: "option" | "sql_result" | "free" | "conclude"; body: string };
  }) => {
    const displayMsg = (payload.answer?.body ?? payload.text ?? "").trim();
    if (!displayMsg || busy) return;

    setBusy(true);
    setPhase("Starting analysis…");
    setStreamingText("");
    setError(null);
    setLines((l) => [...l, { id: `u-${Date.now()}`, role: "user", body: displayMsg }]);

    const ac = new AbortController();
    abortRef.current = ac;

    const currentSessionId = sessionIdRef.current;

    try {
      const res = await fetch("/api/rca/chat", {
        method: "POST",
        signal: ac.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...payload, sessionId: currentSessionId }),
      });
      if (!res.ok || !res.body) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error ?? `Request failed (${res.status}).`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let activeSessionId = currentSessionId;

      for (;;) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        buffer += decoder.decode(chunk, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          const ev = JSON.parse(line.slice(5).trim()) as { type: string; [k: string]: unknown };

          if (ev.type === "session" && typeof ev.sessionId === "number") {
            activeSessionId = ev.sessionId;
            setActiveSessionId(ev.sessionId);
          } else if (ev.type === "phase") {
            setPhase(String(ev.phase ?? ""));
          } else if (ev.type === "tool_start") {
            setLines((l) => [
              ...l,
              {
                id: String(ev.id),
                role: "tool",
                tool: String(ev.tool),
                label: String(ev.label ?? ""),
                queryPreview: String(ev.queryPreview ?? ""),
                status: "running",
              },
            ]);
          } else if (ev.type === "tool_done") {
            setLines((l) =>
              l.map((item) =>
                item.id === String(ev.id)
                  ? {
                      ...item,
                      status: (ev.status as Line["status"]) ?? "ok",
                      ref: ev.ref ? String(ev.ref) : undefined,
                      error: ev.error ? String(ev.error) : undefined,
                    }
                  : item,
              ),
            );
          } else if (ev.type === "text_delta") {
            setStreamingText((prev) => prev + String(ev.delta ?? ""));
          } else if (ev.type === "prompt_card") {
            setStreamingText("");
            setLines((l) => [
              ...l,
              { id: `p-${Date.now()}`, role: "agent", promptCard: ev.card as Line["promptCard"], answered: false },
            ]);
          } else if (ev.type === "rca_saved") {
            setStreamingText("");
            setLines((l) => [
              ...l,
              {
                id: `rca-${Date.now()}`,
                role: "agent",
                published: {
                  caseId: Number(ev.caseId),
                  confidence: String(ev.confidence ?? "medium"),
                  confidenceReason: String(ev.confidenceReason ?? ""),
                  writeup: String(ev.writeup ?? ""),
                  draft: ev.draft as Draft,
                  graph: ev.graph as NonNullable<Line["published"]>["graph"],
                  timeline: (ev.timeline as NonNullable<Line["published"]>["timeline"]) ?? [],
                  found: ev.found as NonNullable<Line["published"]>["found"],
                },
              },
            ]);
          } else if (ev.type === "agent") {
            setStreamingText("");
            setLines((l) => [...l, { id: `a-${Date.now()}`, role: "agent", body: String(ev.body ?? "") }]);
          } else if (ev.type === "error") {
            setError(String(ev.message ?? "Analysis stopped."));
          } else if (ev.type === "done" && typeof ev.sessionId === "number") {
            activeSessionId = ev.sessionId;
            setActiveSessionId(ev.sessionId);
            window.history.replaceState(null, "", `/rca?session=${ev.sessionId}`);
          }
        }
      }
      if (activeSessionId) void refreshSessions();
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setPhase("");
      setStreamingText("");
    }
  };

  const persistCase = async (caseId: number, action: "save" | "confirm", patch: Draft): Promise<boolean> => {
    const fields: Record<string, unknown> = {};
    for (const key of EDITABLE) fields[key] = (patch as unknown as Record<string, unknown>)[key] ?? "";
    const res = await fetch("/api/rca/case", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ caseId, action, fields }),
    });
    if (!res.ok) {
      const b = (await res.json().catch(() => null)) as { error?: string } | null;
      setError(b?.error ?? "Could not save the record.");
      return false;
    }
    if (action === "confirm") {
      setConfirmedCaseId(caseId);
      void refreshSessions();
    }
    return true;
  };

  const removeEvidence = async (id: number) => {
    setEvidence((e) => e.filter((x) => x.id !== id));
    await fetch(`/api/rca/evidence?id=${id}`, { method: "DELETE" }).catch(() => null);
  };

  return (
    <div className="relative flex h-[calc(100dvh-165px)] min-h-[560px] overflow-hidden rounded-[14px] border border-line bg-surface">
      {/* Collapsible chat-sessions sidebar */}
      {sidebarOpen !== false && (
        <aside className={`${sidebarOpen ? "flex" : "hidden lg:flex"} w-[250px] shrink-0 flex-col border-r border-line bg-canvas/50 max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-10 max-lg:bg-canvas max-lg:shadow-xl`}>
          <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
            <button
              type="button"
              onClick={() => { startNew(); setSidebarOpen(null); }}
              className="inline-flex flex-1 items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:border-brand-600"
            >
              <Plus className="size-3.5" />
              New RCA
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(null)}
              aria-label="Close chat history"
              className="grid size-8 shrink-0 place-items-center rounded-[10px] text-ink-2 hover:bg-sunken hover:text-ink lg:hidden"
            >
              <X className="size-4" />
            </button>
          </div>
          <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
            {sessions.map((s) => {
              const active = s.id === sessionId;
              return (
                <li key={s.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => { void loadSession(s.id); setSidebarOpen(null); }}
                    className={`min-w-0 flex-1 rounded-[10px] px-2.5 py-2 text-left transition-colors ${
                      active ? "bg-brand-50 text-brand-700" : "text-ink-2 hover:bg-sunken hover:text-ink"
                    }`}
                  >
                    <p className="truncate text-[13px] font-medium">{s.title || `Case #${s.id}`}</p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <Tag kind={s.status === "confirmed" ? "edited" : "neutral"}>{s.status}</Tag>
                      {s.confidence && <span className="text-[11px] text-ink-3">{s.confidence}</span>}
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label="Archive chat"
                    onClick={() => setArchiveTarget(s)}
                    className="grid size-7 shrink-0 place-items-center rounded-[8px] text-ink-3 opacity-0 hover:bg-sunken hover:text-leave focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              );
            })}
            {sessions.length === 0 && (
              <p className="px-2 py-4 text-[12px] text-ink-3">No saved RCA chats yet.</p>
            )}
          </ul>
        </aside>
      )}

      {/* Main single-column chat window */}
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-line px-4 py-2.5">
          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !(o ?? window.matchMedia("(min-width: 1024px)").matches))}
            aria-label="Toggle chat history"
            className="grid size-8 place-items-center rounded-[10px] text-ink-2 hover:bg-sunken hover:text-ink"
          >
            <PanelLeft className="size-4" />
          </button>
          <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">
            {sessionId ? (sessions.find((s) => s.id === sessionId)?.title || `RCA #${sessionId}`) : "New RCA conversation"}
          </h2>
          {confirmedCaseId && <Tag kind="edited">Confirmed</Tag>}
        </header>

        <Chat
          lines={lines}
          busy={busy}
          phase={phase}
          streamingText={streamingText}
          error={error}
          value={value}
          onChange={setValue}
          onSend={() => {
            const msg = value.trim();
            if (!msg) return;
            setValue("");
            void runTurn({ text: msg });
          }}
          onStop={() => abortRef.current?.abort()}
          onAnswerPrompt={(lineId, kind, answerBody) => {
            setLines((l) => l.map((item) => (item.id === lineId ? { ...item, answered: true } : item)));
            void runTurn({ answer: { kind, body: answerBody } });
          }}
          onOpenEvidence={() => setEvidenceOpen((o) => !o)}
          onSaveCase={(id, patch) => persistCase(id, "save", patch)}
          onConfirmCase={(id, patch) => persistCase(id, "confirm", patch)}
          confirmedCaseId={confirmedCaseId}
          evidence={evidence}
        >
          {evidenceOpen && (
            <EvidencePanel
              sessionId={sessionId}
              onAttached={(id, item) => {
                setActiveSessionId(id);
                setEvidence((e) => [...e, item]);
              }}
              onClose={() => setEvidenceOpen(false)}
            />
          )}
          <EvidenceChips evidence={evidence} onRemove={(id) => void removeEvidence(id)} />
        </Chat>
      </section>

      <Dialog.Root open={archiveTarget !== null} onOpenChange={(open) => { if (!open && !archiving) setArchiveTarget(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-[#1b1a17]/40 backdrop-blur-[2px]" />
          <Dialog.Content
            className="fixed left-1/2 top-1/2 z-50 w-[min(420px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-line bg-surface p-5 shadow-2xl outline-none"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-leave-bg text-leave">
                <Trash2 className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <Dialog.Title className="display text-[26px] leading-tight">Archive this chat?</Dialog.Title>
                <Dialog.Description className="mt-1.5 text-sm leading-6 text-ink-2">
                  It leaves your list and its saved sources are deleted. This cannot be undone.
                </Dialog.Description>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" autoFocus disabled={archiving} onClick={() => setArchiveTarget(null)}>Cancel</Button>
              <Button variant="primary" disabled={archiving} onClick={() => void confirmArchive()} className="bg-leave text-on-brand">
                {archiving ? "Archiving…" : "Archive chat"}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
