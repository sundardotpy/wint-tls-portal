"use client";
// How the answer came about: what was read and what the model thought. Live while it runs, folded into one line after.
// shadcn's Chain of Thought and Reasoning patterns (ui.shadcn.com/docs/ai-elements), on Trace.
import { useState } from "react";
import { ArrowUpRight, Brain, CircleAlert, CircleCheck, CircleMinus, LoaderCircle } from "lucide-react";
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";
import type { Call, Line } from "./types";

export type Step = Extract<Line, { role: "tool" | "thinking" }>;

const STATUS = {
  running: { icon: <LoaderCircle className="animate-spin" />, word: "Reading" },
  ok: { icon: <CircleCheck />, word: "Read" },
  empty: { icon: <CircleMinus />, word: "Nothing found" },
  error: { icon: <CircleAlert />, word: "Could not be read" },
};

function Source({ call }: { call: Call }) {
  const { icon, word } = STATUS[call.status];
  const line = (
    <TraceLine status={call.status === "running" || call.status === "error" ? call.status : undefined}>
      <TraceIcon>{icon}</TraceIcon>
      <span className="sr-only">{word}:</span>
      <TraceTitle className="shrink-0 font-medium text-foreground">{call.label}</TraceTitle>
      <TraceDescription className="min-w-0 shrink truncate text-muted-foreground">{call.queryPreview}{call.status === "empty" && " · nothing found"}</TraceDescription>
      {call.ref && <TraceIcon><ArrowUpRight /></TraceIcon>}
    </TraceLine>
  );
  return (
    <>
      {call.ref ? <a href={call.ref} target="_blank" rel="noreferrer">{line}</a> : line}
      {call.error && <p className="pl-6 text-sm text-destructive">{call.error}</p>}
    </>
  );
}

function Thinking({ step }: { step: Extract<Step, { role: "thinking" }> }) {
  const [open, setOpen] = useState<boolean>(); // once the TL opens or closes it, that choice stays
  const { running } = step;
  return (
    <TraceCollapsible open={open ?? running} onOpenChange={setOpen}>
      <TraceCollapsibleTrigger>
        <TraceLine status={running ? "running" : undefined}>
          <TraceIcon><Brain /></TraceIcon>
          <TraceTitle>{running ? "Thinking" : `Thought for ${Math.max(1, step.seconds)}s`}</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      {/* Reversed while it runs, so the newest words stay in view. Not read out: it changes many times a second. */}
      <TraceCollapsibleContent aria-live="off" className={`max-h-64 overflow-y-auto text-[13px] ${running ? "flex flex-col-reverse" : ""}`}>
        <div className="whitespace-pre-wrap">{step.text.trim()}</div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

export function ChainOfThought({ steps, live }: { steps: Step[]; live: boolean }) {
  const rows = (
    <Trace>{steps.map((s) => (s.role === "tool" ? <Source key={s.id} call={s.call} /> : <Thinking key={s.id} step={s} />))}</Trace>
  );
  if (live) return rows;

  const calls = steps.flatMap((s) => (s.role === "tool" ? [s.call] : []));
  const failed = calls.filter((c) => c.status === "error").length;
  const seconds = steps.reduce((n, s) => n + (s.role === "thinking" ? Math.max(1, s.seconds) : 0), 0);
  const title = [
    calls.length && `Checked ${calls.length} ${calls.length === 1 ? "source" : "sources"}`,
    seconds && `${calls.length ? "thought" : "Thought"} for ${seconds}s`,
  ].filter(Boolean).join(" · ");
  return (
    <Trace>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine><TraceTitle>{title}</TraceTitle>{failed > 0 && <span className="shrink-0 text-destructive">{failed} could not be read</span>}</TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>{rows}</TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}
