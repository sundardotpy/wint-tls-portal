"use client";
// The RCA page: paste a link, read the summary, feed back a query result or ask a follow-up.
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, LoaderCircle, Plus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { Message, MessageContent } from "@/components/ui/message";
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { PageHead } from "@/core/shell/PageHead";
import type { Citation } from "../citations";
import type { HarnessEvent } from "../harness";
import { Composer } from "./Composer";
import { History } from "./History";
import { Progress } from "./Progress";
import { Linked, RichText } from "./RichText";
import { Share } from "./Share";
import { SummaryCard } from "./SummaryCard";
import { closeSteps, startPhase, type Line, type Step, type SummaryLine } from "./types";

/** Plain questions the analyst can answer from what it has already read. Confirming removes that text, so they go too. */
const FOLLOW_UPS = ["Draft a reply to the customer", "Explain it in simpler words", "How do we stop this happening again?"];

type StreamEvent = HarnessEvent
  | { type: "session" | "done"; sessionId: number }
  | ({ type: "summary" } & SummaryLine)
  | { type: "agent"; body: string; citations?: Citation[] }
  | { type: "error"; message: string };

type Block = Exclude<Line, Step> | { id: string; role: "steps"; steps: Step[] };

/** Phases, reads and thinking that follow each other are shown as one card. */
function toBlocks(lines: Line[]): Block[] {
  const out: Block[] = [];
  for (const line of lines) {
    const last = out.at(-1);
    if (line.role !== "phase" && line.role !== "tool" && line.role !== "thinking") out.push(line);
    else if (last?.role === "steps") last.steps.push(line);
    else out.push({ id: `steps-${line.id}`, role: "steps", steps: [line] });
  }
  return out;
}

async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = body.pipeThrough(new TextDecoderStream() as ReadableWritablePair<string, Uint8Array>).getReader();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += value;
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) if (part.startsWith("data:")) yield JSON.parse(part.slice(5));
  }
}

export function Rca({ sessionId: saved, lines: savedLines, confirmed: savedConfirmed, children }: {
  sessionId: number | null; lines: Line[]; confirmed: boolean; children?: React.ReactNode;
}) {
  const router = useRouter();
  const sessionId = useRef(saved);
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const answer = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(savedLines);
  const [confirmed, setConfirmed] = useState(savedConfirmed);
  const [value, setValue] = useState("");
  const [phase, setPhase] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [atEnd, setAtEnd] = useState(true);
  const busy = phase !== "";

  useEffect(() => () => abort.current?.abort(), []);
  // Follow the work as it grows, until the TL scrolls up; being back at the end follows again.
  const toEnd = () => { stick.current = true; window.scrollTo({ top: document.documentElement.scrollHeight }); };
  useEffect(() => {
    let last = window.scrollY;
    const check = () => {
      const end = document.documentElement.scrollHeight - window.innerHeight - window.scrollY < 80;
      if (end) stick.current = true;
      else if (window.scrollY < last) stick.current = false;
      last = window.scrollY;
      setAtEnd(end);
    };
    const grown = new ResizeObserver(() => { if (stick.current && abort.current) toEnd(); check(); });
    if (log.current) grown.observe(log.current);
    window.addEventListener("scroll", check, { passive: true });
    return () => { grown.disconnect(); window.removeEventListener("scroll", check); };
  }, []);
  // A finished summary is read from its top: its first line is the answer. The wait is for the progress card to fold.
  const answered = busy && lines.at(-1)?.role === "summary";
  useLayoutEffect(() => {
    if (!answered) return;
    abort.current = null; // nothing left to follow or stop
    stick.current = false;
    const t = setTimeout(() => answer.current?.scrollIntoView({ block: "start" }), 250);
    return () => clearTimeout(t);
  }, [answered]);

  // A saved chat opens at its latest answer. After a frame, because Next scrolls a new page to its top first.
  useEffect(() => {
    if (saved === null) return;
    const f = requestAnimationFrame(() => answer.current?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(f);
  }, [saved]);

  const add = (line: Line) => setLines((l) => [...l, line]);
  const think = (delta: string) => setLines((l) => {
    const last = l.at(-1);
    return last?.role === "thinking" && last.running
      ? [...l.slice(0, -1), { ...last, text: last.text + delta, seconds: Math.round((Date.now() - last.startedAt) / 1000) }]
      : [...l, { id: id(), role: "thinking", text: delta, running: true, startedAt: Date.now(), seconds: 0 }];
  });
  const stopThinking = () => setLines((l) => (l.some((x) => x.role === "thinking" && x.running) ? l.map((x) => (x.role === "thinking" ? { ...x, running: false } : x)) : l));
  const id = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(36);

  const finish = (status: "complete" | "stopped" | "error") => { const now = Date.now(); setLines((l) => closeSteps(l, status, now)); };

  const send = async (text: string, isResult = false) => {
    if (busy || !text.trim()) return;
    setPhase("Starting");
    setError("");
    setDraft("");
    stick.current = true;
    add({ id: id(), role: "tl", body: text, isResult });
    if (!isResult) setValue("");
    const turn = id(); // read ids start over on each turn
    let failed = false;
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/rca/chat", {
        method: "POST", signal: abort.current.signal, headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, kind: isResult ? "sql_result" : "text", sessionId: sessionId.current }),
      });
      if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `Request failed (${res.status}).`);
      for await (const ev of readEvents(res.body)) {
        if (ev.type === "reasoning_delta") { think(ev.delta); continue; }
        stopThinking();
        if (ev.type === "session") sessionId.current = ev.sessionId;
        else if (ev.type === "phase") {
          setPhase(ev.phase);
          const phaseId = id(), now = Date.now();
          setLines((l) => startPhase(l, ev.phase, phaseId, now));
        }
        else if (ev.type === "text_delta") setDraft((d) => d + ev.delta);
        else if (ev.type === "tool_start") add({ id: turn + ev.id, role: "tool", call: { id: turn + ev.id, label: ev.label, queryPreview: ev.queryPreview, status: "running" } });
        else if (ev.type === "tool_done") {
          setLines((l) => l.map((x) => (x.role === "tool" && x.id === turn + ev.id ? { ...x, call: { ...x.call, status: ev.status, ref: ev.ref, error: ev.error } } : x)));
        } else if (ev.type === "summary") {
          setDraft("");
          setConfirmed(false);
          finish("complete");
          add({ id: id(), role: "summary", caseId: ev.caseId, summary: ev.summary, found: ev.found });
        } else if (ev.type === "agent") {
          setDraft("");
          finish("complete");
          add({ id: id(), role: "agent", body: ev.body, citations: ev.citations });
        } else if (ev.type === "error") { failed = true; finish("error"); setError(ev.message); }
      }
    } catch (e) {
      failed = true;
      const stopped = (e as Error).name === "AbortError";
      if (!stopped) setError(e instanceof Error ? e.message : String(e));
      finish(stopped ? "stopped" : "error");
    }
    finish("complete"); // whatever is still open
    abort.current = null;
    if (failed && !isResult) setValue((v) => v || text);
    setPhase("");
    setDraft("");
    // The address now names this chat, so it can be reloaded, and Back goes to the start screen.
    if (!failed && sessionId.current) {
      const url = `/rca?session=${sessionId.current}`;
      if (window.location.pathname + window.location.search !== url) window.history.pushState(null, "", url);
    }
  };

  const clear = () => {
    abort.current?.abort();
    sessionId.current = null;
    setLines([]);
    setConfirmed(false);
    setError("");
    setValue("");
  };
  const startNew = () => { clear(); router.push("/rca"); router.refresh(); };

  // The address of a new chat is set without loading a page, so Back and Forward over it have to load the right one here.
  useEffect(() => {
    const moved = () => {
      if (window.location.pathname !== "/rca") return;
      const wanted = Number(new URLSearchParams(window.location.search).get("session")) || null;
      if (wanted === sessionId.current) return;
      clear();
      router.refresh();
    };
    window.addEventListener("popstate", moved);
    return () => window.removeEventListener("popstate", moved);
  }, [router]);

  const started = lines.length > 0;
  const blocks = toBlocks(lines);
  const lastSummary = blocks.findLast((b) => b.role === "summary")?.id;
  const lastAnswer = blocks.findLast((b) => b.role === "summary" || b.role === "agent")?.id;

  const lastRole = blocks.at(-1)?.role;
  const waiting = busy && lastRole === "tl"; // before the first phase

  // The parts keep their places when the chat starts, so the message box stays the same element and keeps the cursor.
  return (
    <>
      <PageHead title="RCA">
        <History current={sessionId.current} busy={busy} onArchived={(id) => { if (id === sessionId.current) startNew(); else if (!started) router.refresh(); }} />
        {started && sessionId.current !== null && <Share key={sessionId.current} sessionId={sessionId.current} busy={busy} />}
        {started && <Button variant="outline" size="sm" onClick={startNew}><Plus />New RCA</Button>}
      </PageHead>
      <div className="mx-auto flex w-full max-w-[808px] flex-col px-4 md:min-h-[calc(100dvh-4rem)] md:px-6">
        {!started && (
          <div className="pt-10 pb-6 text-center md:pt-[14vh]">
            <h2 className="text-2xl font-semibold tracking-[-0.02em]">Which case should we look into?</h2>
            <p className="mx-auto mt-2 max-w-[52ch] text-sm text-balance text-ink-2">Paste a link to see what happened, what went wrong and what to do next.</p>
          </div>
        )}
        <p role="status" className="sr-only">{busy ? phase : ""}</p>
        <div ref={log} role="log" aria-label="Analysis" aria-busy={busy} className={started ? "space-y-5 pt-6 pb-8" : "hidden"}>
          {blocks.map((b, i) => {
            if (b.role === "steps") return <Progress key={b.id} steps={b.steps} live={busy && i === blocks.length - 1} />;
            if (b.role === "tl" && b.isResult) {
              return (
                <Message key={b.id} align="end">
                  <MessageContent>
                    <Bubble align="end" variant="muted"><BubbleContent>
                      <TraceCollapsible>
                        <TraceCollapsibleTrigger><TraceLine><TraceTitle>Query result you pasted</TraceTitle></TraceLine></TraceCollapsibleTrigger>
                        <TraceCollapsibleContent className="max-h-56 overflow-auto font-mono text-xs whitespace-pre">{b.body}</TraceCollapsibleContent>
                      </TraceCollapsible>
                    </BubbleContent></Bubble>
                  </MessageContent>
                </Message>
              );
            }
            if (b.role === "tl") {
              return (
                <Message key={b.id} align="end">
                  <MessageContent><Bubble align="end" variant="muted"><BubbleContent className="rounded-2xl px-4 py-2.5 text-[15px] whitespace-pre-wrap"><Linked text={b.body} /></BubbleContent></Bubble></MessageContent>
                </Message>
              );
            }
            if (b.role === "agent") return <Message key={b.id} ref={b.id === lastAnswer ? answer : undefined} className="scroll-mt-20"><MessageContent><RichText text={b.body} citations={b.citations} /></MessageContent></Message>;
            return (
              <div key={b.id} ref={b.id === lastAnswer ? answer : undefined} className="scroll-mt-20">
                <SummaryCard line={b} latest={b.id === lastSummary} busy={busy} confirmed={confirmed} onResult={(t) => void send(t, true)} onConfirmed={() => setConfirmed(true)} />
              </div>
            );
          })}
          {draft && <RichText text={draft.replace(/\s*\[[^\]]*$/, "")} />}
          {waiting && (
            <Trace>
              <TraceLine status="running"><TraceIcon><LoaderCircle className="animate-spin" /></TraceIcon><TraceTitle>{phase}…</TraceTitle></TraceLine>
            </Trace>
          )}
          {!busy && !confirmed && lastSummary && (lastRole === "summary" || lastRole === "agent") && (
            <div role="group" aria-label="Suggested follow-ups" className="flex flex-wrap gap-2">
              {FOLLOW_UPS.map((q) => <Button key={q} variant="outline" onClick={() => void send(q)}>{q}</Button>)}
            </div>
          )}
        </div>
        {/* On a phone it sits above the tab bar. */}
        <div className={started ? "sticky bottom-[72px] z-10 mt-auto bg-canvas pb-3 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-6 before:bg-linear-to-t before:from-canvas before:to-transparent md:bottom-2 md:pb-4" : ""}>
          {started && !atEnd && (
            <Button variant="outline" size="icon" aria-label="Go to the latest" className="absolute -top-11 left-1/2 z-10 -translate-x-1/2" onClick={toEnd}><ArrowDown /></Button>
          )}
          {error && <Alert variant="destructive" className="mb-2">{error}</Alert>}
          <Composer value={value} onChange={setValue} onSend={() => void send(value)} onStop={() => abort.current?.abort()} busy={busy} started={started} />
        </div>
        {!started && <div className="pt-10 pb-10">{children}</div>}
      </div>
    </>
  );
}
