"use client";
// The conversation: the TL's messages, what the agent did, and the composer.
import { useEffect, useRef } from "react";
import { Loader2, Paperclip, Send } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { SOURCE_LABEL } from "@/modules/rca/framework";
import { Activity } from "./Activity";
import type { Evidence, Line } from "./types";

const INPUTS = [
  ["A phone number", "the customer's, to find every chat about them"],
  ["A Robylon chat link", "that chat, and the case around it"],
  ["A Slack thread link", "the thread, and the case it belongs to"],
];

type Group = Line | { role: "tools"; rows: Line[] };

/** The tool calls of one run sit together, the way an agent shows its work. */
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

/** One agent turn: what it found, the timeline it read, and what happens next. */
function AgentTurn({ line }: { line: Line }) {
  return (
    <div className="flex gap-3">
      <span
        aria-hidden
        className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-surface"
      >
        R
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-ink-2">RCA agent</p>
        {line.body && (
          <p className="mt-1 max-w-[62ch] whitespace-pre-line break-words text-[15px] leading-6 text-ink">{line.body}</p>
        )}

        {line.timeline && line.timeline.length > 0 && (
          <section className="mt-3 rounded-[14px] border border-line bg-sunken/50 px-3.5 py-3">
            <h3 className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">Timeline</h3>
            <ol className="mt-2 space-y-2">
              {line.timeline.map((t, i) => (
                <li key={i} className="grid grid-cols-[92px_minmax(0,1fr)] gap-3 text-[14px] leading-5">
                  <span className="truncate text-[12px] text-ink-3" title={t.at}>{t.at}</span>
                  <span className="min-w-0">
                    <span className="break-words text-ink">{t.what}</span>
                    {t.ref && (
                      <a
                        href={t.ref}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-1.5 text-[13px] text-brand-700 underline decoration-brand-700/30 underline-offset-2 transition-colors duration-150 hover:decoration-brand-700"
                      >
                        {SOURCE_LABEL[t.source as keyof typeof SOURCE_LABEL] ?? t.source}
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {line.action?.what && (
          <section className="mt-2 rounded-[14px] border border-line bg-sunken/50 px-3.5 py-3">
            <h3 className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">What happens next</h3>
            <p className="mt-1 max-w-[62ch] break-words text-[15px] leading-6 text-ink">{line.action.what}</p>
            {(line.action.owner || line.action.due) && (
              <p className="mt-1 text-[13px] text-ink-2">
                {[line.action.owner, line.action.due].filter(Boolean).join(" · ")}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

export function Chat({
  lines,
  busy,
  phase,
  error,
  value,
  onChange,
  onSend,
  onOpenEvidence,
  evidence,
  onRemoveEvidence,
  children,
}: {
  lines: Line[];
  busy: boolean;
  phase: string;
  error: string | null;
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onOpenEvidence: () => void;
  evidence: Evidence[];
  onRemoveEvidence: (id: number) => void;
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
  }, [lines.length, busy]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="log"
        aria-live="polite"
        aria-label="The analysis conversation"
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 md:px-5"
      >
        {lines.length === 0 && !busy ? (
          <div className="mx-auto max-w-[440px] pt-8">
            <p className="text-[17px] leading-7 text-ink">Ask for the root cause of one case.</p>
            <p className="mt-2 text-[15px] leading-6 text-ink-2">
              The agent reads Robylon, Slack and the knowledge base, then drafts the case for you to correct and
              confirm.
            </p>
            <ul className="mt-5 space-y-2">
              {INPUTS.map(([what, how]) => (
                <li key={what} className="flex gap-3 text-[14px] leading-5">
                  <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-line-strong" />
                  <span>
                    <span className="font-medium text-ink">{what}</span>
                    <span className="text-ink-2"> — {how}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          group(lines).map((g, i) => {
            if (g.role === "tools") {
              return (
                <Activity
                  key={`tools-${i}`}
                  calls={g.rows.map((r) => ({ tool: r.tool ?? "", status: r.status ?? "", error: r.error }))}
                  live={busy}
                />
              );
            }
            if (g.role === "user") {
              return (
                <div key={`user-${i}`} className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-[18px] rounded-br-[6px] bg-brand-50 px-4 py-2.5 text-[15px] leading-6 text-ink">
                    {g.body}
                  </p>
                </div>
              );
            }
            return <AgentTurn key={`agent-${i}`} line={g} />;
          })
        )}

        {busy && (
          <div className="flex gap-3">
            <span aria-hidden className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brand-100">
              <Loader2 className="size-4 animate-spin text-brand-700" />
            </span>
            <div>
              <p className="text-[13px] font-medium text-ink-2">{phase}</p>
              <p className="mt-0.5 text-[13px] text-ink-3">The record appears here when it is ready.</p>
            </div>
          </div>
        )}

        {error && (
          <p role="status" className="rounded-[12px] border border-leave/30 bg-leave-bg/50 px-3 py-2 text-[14px] text-leave">
            {error}
          </p>
        )}
        <div ref={end} />
      </div>

      <div className="border-t border-line bg-surface px-4 py-3 md:px-5">
        {children}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSend();
          }}
        >
          <div className="flex items-end gap-2 rounded-[18px] border border-line bg-canvas p-1.5 transition-colors duration-150 focus-within:border-brand-600">
            <label className="sr-only" htmlFor="rca-composer">Ask for a root cause analysis</label>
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
              placeholder="Phone number or chat link…"
              className="max-h-[180px] min-h-[44px] flex-1 resize-none bg-transparent px-2.5 py-2.5 text-[15px] leading-6 text-ink outline-none placeholder:text-ink-3 disabled:opacity-60"
            />
            <Button type="submit" variant="primary" disabled={busy || !value.trim()} className="h-11 px-3">
              <span className="sr-only">Send</span>
              <Send aria-hidden className="size-4" />
            </Button>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onOpenEvidence}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[12px] px-2 text-[13px] text-ink-2 transition-colors duration-150 hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              <Paperclip aria-hidden className="size-4" />
              Attach evidence
            </button>
            <p className="truncate text-[13px] text-ink-3">Enter to send</p>
          </div>
        </form>
      </div>
    </div>
  );
}
