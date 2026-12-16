"use client";
// Single-column conversational RCA feed: live search trail, controlled TL prompt cards,
// final write-up + interactive node-of-cards, and composer.
import { useEffect, useRef } from "react";
import { Loader2, Paperclip, Send, Square } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { Activity } from "./Activity";
import { AskTlCard, SqlPromptCard } from "./PromptCards";
import { RichText } from "./RichText";
import { WriteupCard } from "./WriteupCard";
import type { Draft, Evidence, Line } from "./types";

type Group = Line | { role: "tools"; rows: Line[] };

function group(lines: Line[]): Group[] {
  const out: Group[] = [];
  for (const line of lines) {
    const last = out[out.length - 1];
    if (line.role === "tool" && last && last.role === "tools") last.rows.push(line);
    else if (line.role === "tool") out.push({ role: "tools", rows: [line] });
    else out.push(line);
  }
  return out;
}

export function Chat({
  lines,
  busy,
  phase,
  streamingText,
  error,
  value,
  onChange,
  onSend,
  onStop,
  onAnswerPrompt,
  onOpenEvidence,
  onSaveCase,
  onConfirmCase,
  confirmedCaseId,
  children,
}: {
  lines: Line[];
  busy: boolean;
  phase: string;
  streamingText: string;
  error: string | null;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  onAnswerPrompt: (lineId: number | string, kind: "option" | "sql_result" | "free" | "conclude", body: string) => void;
  onOpenEvidence: () => void;
  onSaveCase: (caseId: number, patch: Draft) => Promise<boolean>;
  onConfirmCase: (caseId: number, patch: Draft) => Promise<boolean>;
  confirmedCaseId: number | null;
  evidence: Evidence[];
  children?: React.ReactNode;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [lines.length, busy, streamingText]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="log"
        aria-live="polite"
        aria-label="RCA conversation"
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5 md:px-7"
      >
        {lines.length === 0 && !busy ? (
          <div className="mx-auto max-w-[600px] pt-8">
            <h2 className="display text-[32px] text-ink">Describe the issue or drop a link.</h2>
            <p className="mt-2 text-[15px] leading-6 text-ink-2">
              I will search Robylon (current &amp; prior chats), Slack, and CX QA Ops KB, ask focused questions or
              generate a Metabase SQL check if needed, and build the RCA write-up + causal card map once confident.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-[880px] space-y-4">
            {group(lines).map((g, i) => {
              if (g.role === "tools") {
                return (
                  <Activity
                    key={`tools-${i}`}
                    calls={g.rows.map((r) => ({
                      id: String(r.id),
                      tool: r.tool ?? "",
                      label: r.label,
                      queryPreview: r.queryPreview,
                      status: r.status ?? "ok",
                      ref: r.ref,
                      error: r.error,
                    }))}
                    live={busy}
                  />
                );
              }
              if (g.role === "user") {
                return (
                  <div key={`user-${g.id}`} className="flex justify-end">
                    <p className="max-w-[82%] whitespace-pre-wrap rounded-[14px] rounded-br-[6px] bg-brand-50 px-4 py-2.5 text-[15px] leading-6 text-ink">
                      {g.body}
                    </p>
                  </div>
                );
              }
              return (
                <div key={`agent-${g.id}`} className="flex gap-3">
                  <span
                    aria-hidden
                    className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-surface"
                  >
                    R
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">RCA Analyst</p>
                    {g.body && !g.published && !(g.promptCard?.kind === "ask_tl" && g.body.trim() === g.promptCard.question.trim()) && (
                      <div className="mt-1">
                        <RichText text={g.body} />
                      </div>
                    )}

                    {g.promptCard?.kind === "ask_tl" && (
                      <AskTlCard
                        card={g.promptCard}
                        disabled={busy}
                        answered={g.answered}
                        onReply={(kind, body) => onAnswerPrompt(g.id, kind, body)}
                      />
                    )}

                    {g.promptCard?.kind === "propose_sql" && (
                      <SqlPromptCard
                        card={g.promptCard}
                        disabled={busy}
                        answered={g.answered}
                        onSubmitResult={(resText) => onAnswerPrompt(g.id, "sql_result", `SQL query output:\n${resText}`)}
                        onSkip={() => onAnswerPrompt(g.id, "conclude", "I cannot run that SQL right now — please conclude with current evidence.")}
                      />
                    )}

                    {g.published && (
                      <WriteupCard
                        caseId={g.published.caseId}
                        confidence={g.published.confidence}
                        confidenceReason={g.published.confidenceReason}
                        writeup={g.published.writeup}
                        draft={g.published.draft}
                        graph={g.published.graph}
                        timeline={g.published.timeline}
                        found={g.published.found}
                        confirmed={confirmedCaseId === g.published.caseId}
                        onAskNode={(prompt) => {
                          onChange(prompt);
                          box.current?.focus();
                        }}
                        onSaveCase={onSaveCase}
                        onConfirmCase={onConfirmCase}
                      />
                    )}
                  </div>
                </div>
              );
            })}

            {busy && (
              <div className="flex gap-3">
                <span aria-hidden className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brand-100">
                  <Loader2 className="size-4 animate-spin text-brand-700" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-ink-2">{phase || "Working…"}</p>
                  {streamingText && (
                    <div className="mt-1 opacity-90">
                      <RichText text={streamingText} />
                    </div>
                  )}
                </div>
              </div>
            )}

            {error && (
              <p role="status" className="rounded-[14px] border border-leave/30 bg-leave-bg/50 px-3 py-2 text-[14px] text-leave">
                {error}
              </p>
            )}
          </div>
        )}
        <div ref={end} />
      </div>

      <div className="border-t border-line bg-surface px-4 py-3 md:px-7">
        <div className="mx-auto max-w-[880px]">
          {children}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSend();
            }}
          >
            <div className="flex items-end gap-2 rounded-[14px] border border-line bg-canvas p-1.5 transition-colors duration-150 focus-within:border-brand-600">
              <label className="sr-only" htmlFor="rca-composer">Describe the issue or paste a link</label>
              <textarea
                id="rca-composer"
                ref={box}
                rows={1}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    onSend();
                  }
                }}
                disabled={busy}
                placeholder="Describe the issue, or paste a phone number, Robylon link, or Slack thread…"
                className="max-h-[180px] min-h-[44px] flex-1 resize-none bg-transparent px-2.5 py-2.5 text-base md:text-sm leading-6 text-ink outline-none placeholder:text-ink-3 disabled:opacity-60"
              />
              {busy ? (
                <Button type="button" onClick={onStop} className="h-11 px-3">
                  <Square aria-hidden className="size-4" />
                  <span className="sr-only">Stop</span>
                </Button>
              ) : (
                <Button type="submit" variant="primary" disabled={!value.trim()} className="h-11 px-3">
                  <span className="sr-only">Send</span>
                  <Send aria-hidden className="size-4" />
                </Button>
              )}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onOpenEvidence}
                className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[10px] px-2 text-[13px] text-ink-2 transition-colors hover:bg-sunken hover:text-ink"
              >
                <Paperclip aria-hidden className="size-4" />
                Attach evidence
              </button>
              <p className="truncate text-[12px] text-ink-3">Enter to send · Shift+Enter for new line</p>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
