"use client";
// The RCA page: paste a link, read the summary, feed back a query result or ask a follow-up.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Plus, Send, Square } from "lucide-react";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupText, InputGroupTextarea } from "@/components/ui/input-group";
import { Message, MessageContent } from "@/components/ui/message";
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import type { HarnessEvent } from "../harness";
import { ChainOfThought, type Step } from "./ChainOfThought";
import { RichText } from "./RichText";
import { SummaryCard } from "./SummaryCard";
import type { Line, SummaryLine } from "./types";

type StreamEvent = HarnessEvent
  | { type: "session" | "done"; sessionId: number }
  | ({ type: "summary" } & SummaryLine)
  | { type: "agent"; body: string }
  | { type: "error"; message: string };

type Block = Exclude<Line, Step> | { id: string; role: "steps"; steps: Step[] };

/** Reads and thinking that follow each other are shown as one chain. */
function toBlocks(lines: Line[]): Block[] {
  const out: Block[] = [];
  for (const line of lines) {
    const last = out.at(-1);
    if (line.role !== "tool" && line.role !== "thinking") out.push(line);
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
  const end = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(savedLines);
  const [confirmed, setConfirmed] = useState(savedConfirmed);
  const [value, setValue] = useState("");
  const [phase, setPhase] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const busy = phase !== "";

  useEffect(() => () => abort.current?.abort(), []);
  // Follow the work as it comes, but land on the top of a finished summary: its first line is the answer.
  const answered = lines.at(-1)?.role === "summary";
  useEffect(() => {
    if (!busy) return;
    if (answered) answer.current?.scrollIntoView({ block: "start" });
    else end.current?.scrollIntoView({ block: "nearest" });
  }, [busy, answered, lines.length]);

  const add = (line: Line) => setLines((l) => [...l, line]);
  const think = (delta: string) => setLines((l) => {
    const last = l.at(-1);
    return last?.role === "thinking" && last.running
      ? [...l.slice(0, -1), { ...last, text: last.text + delta, seconds: Math.round((Date.now() - last.startedAt) / 1000) }]
      : [...l, { id: id(), role: "thinking", text: delta, running: true, startedAt: Date.now(), seconds: 0 }];
  });
  const stopThinking = () => setLines((l) => (l.some((x) => x.role === "thinking" && x.running) ? l.map((x) => (x.role === "thinking" ? { ...x, running: false } : x)) : l));
  const id = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(36);

  const send = async (text: string, isResult = false) => {
    if (busy || !text.trim()) return;
    setPhase("Starting");
    setError("");
    setDraft("");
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
        else if (ev.type === "phase") setPhase(ev.phase);
        else if (ev.type === "text_delta") setDraft((d) => d + ev.delta);
        else if (ev.type === "tool_start") add({ id: turn + ev.id, role: "tool", call: { id: turn + ev.id, label: ev.label, queryPreview: ev.queryPreview, status: "running" } });
        else if (ev.type === "tool_done") {
          setLines((l) => l.map((x) => (x.role === "tool" && x.id === turn + ev.id ? { ...x, call: { ...x.call, status: ev.status, ref: ev.ref, error: ev.error } } : x)));
        } else if (ev.type === "summary") {
          setDraft("");
          setConfirmed(false);
          add({ id: id(), role: "summary", caseId: ev.caseId, summary: ev.summary, found: ev.found });
        } else if (ev.type === "agent") {
          setDraft("");
          add({ id: id(), role: "agent", body: ev.body });
        } else if (ev.type === "error") { failed = true; setError(ev.message); }
      }
    } catch (e) {
      failed = true;
      const stopped = (e as Error).name === "AbortError";
      setError(stopped ? "Stopped." : e instanceof Error ? e.message : String(e));
      setLines((l) => l.map((x) => (x.role === "tool" && x.call.status === "running" ? { ...x, call: { ...x.call, status: "error", error: "Stopped" } } : x)));
    }
    stopThinking();
    if (failed && !isResult) setValue((v) => v || text);
    setPhase("");
    setDraft("");
    // The address now names this chat, so it can be reloaded and shared with yourself.
    if (!failed && sessionId.current) window.history.replaceState(null, "", `/rca?session=${sessionId.current}`);
  };

  const startNew = () => {
    abort.current?.abort();
    sessionId.current = null;
    setLines([]);
    setConfirmed(false);
    setError("");
    setValue("");
    router.push("/rca");
    router.refresh();
  };

  const started = lines.length > 0;
  const blocks = toBlocks(lines);
  const lastSummary = blocks.findLast((b) => b.role === "summary")?.id;

  const last = lines.at(-1);
  const thinking = last?.role === "thinking" && last.running;

  const composer = (
    <form onSubmit={(e) => { e.preventDefault(); void send(value); }} className="space-y-2">
      <label htmlFor="rca-input" className={started ? "sr-only" : "block text-sm font-semibold"}>{started ? "Follow-up" : "Slack thread or Robylon link"}</label>
      <InputGroup className="rounded-lg bg-card">
        <InputGroupTextarea id="rca-input" value={value} onChange={(e) => setValue(e.target.value)} autoFocus={!started}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(value); } }}
          placeholder={started ? "Ask a follow-up, or add what you know" : "Paste one or more links. You can add a phone number or what the customer said."}
          className={started ? "max-h-48" : "min-h-24 max-h-80"} />
        <InputGroupAddon align="block-end">
          {!started && <InputGroupText className="text-xs font-normal">Takes about a minute. Sources are only read, never changed.</InputGroupText>}
          {busy
            ? <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={() => abort.current?.abort()}><Square />Stop</Button>
            : <Button size="sm" className="ml-auto" disabled={!value.trim()}><Send />{started ? "Send" : "Analyse"}</Button>}
        </InputGroupAddon>
      </InputGroup>
    </form>
  );

  return (
    <div className="mx-auto w-full max-w-[820px] space-y-5">
      {started && <div className="flex justify-end"><Button variant="outline" size="sm" onClick={startNew}><Plus />New RCA</Button></div>}
      <div role="log" aria-label="Analysis" aria-live="polite" aria-busy={busy} className="space-y-5 empty:hidden">
        {blocks.map((b, i) => {
          if (b.role === "steps") return <ChainOfThought key={b.id} steps={b.steps} live={busy && i === blocks.length - 1} />;
          if (b.role === "tl" && b.isResult) {
            return (
              <Trace key={b.id}>
                <TraceCollapsible>
                  <TraceCollapsibleTrigger><TraceLine><TraceTitle>Query result you pasted</TraceTitle></TraceLine></TraceCollapsibleTrigger>
                  <TraceCollapsibleContent className="max-h-56 overflow-auto font-mono text-xs whitespace-pre">{b.body}</TraceCollapsibleContent>
                </TraceCollapsible>
              </Trace>
            );
          }
          if (b.role === "tl") {
            return (
              <Message key={b.id} align="end">
                <MessageContent><Bubble align="end" variant="muted"><BubbleContent className="text-[15px] whitespace-pre-wrap">{b.body}</BubbleContent></Bubble></MessageContent>
              </Message>
            );
          }
          if (b.role === "agent") return <Message key={b.id}><MessageContent><RichText text={b.body} /></MessageContent></Message>;
          return (
            <div key={b.id} ref={b.id === lastSummary ? answer : undefined} className="scroll-mt-4">
              <SummaryCard line={b} latest={b.id === lastSummary} busy={busy} confirmed={confirmed} onResult={(t) => void send(t, true)} onConfirmed={() => setConfirmed(true)} />
            </div>
          );
        })}
        {draft && <RichText text={draft} />}
      </div>
      {busy && !thinking && (
        <Trace>
          <TraceLine status="running"><TraceIcon><LoaderCircle className="animate-spin" /></TraceIcon><TraceTitle role="status">{phase}…</TraceTitle></TraceLine>
        </Trace>
      )}
      {error && <p role="alert" className="rounded-lg bg-leave-bg px-4 py-3 text-sm text-leave">{error}</p>}
      {composer}
      <div ref={end} />
      {!started && children}
    </div>
  );
}
