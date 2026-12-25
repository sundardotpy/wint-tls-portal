"use client";
// What one turn did, as a list of tasks with the sources read and the thinking under each. Open while it runs, folded into its
// header after. Modelled on HeroUI Pro's Agent Progress (heroui.pro/docs/react/components/agent-progress), on Trace.
import { useEffect, useState } from "react";
import { ArrowUpRight, Brain, ChevronDown, CircleAlert, CircleCheck, CircleMinus, CirclePause, LoaderCircle } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle,
} from "@/components/ui/trace";
import { toTasks, type Call, type Step, type Task } from "./types";

const STATUS = {
  running: { icon: <LoaderCircle className="animate-spin" />, word: "Reading" },
  ok: { icon: <CircleCheck />, word: "Read" },
  empty: { icon: <CircleMinus />, word: "Nothing found" },
  error: { icon: <CircleAlert />, word: "Could not be read" },
};

const MARK = {
  active: { icon: <LoaderCircle className="animate-spin text-brand-700" />, word: "In progress" },
  complete: { icon: <CircleCheck className="text-brand-700" />, word: "Done" },
  stopped: { icon: <CirclePause className="text-ink-3" />, word: "Stopped" },
  error: { icon: <CircleAlert className="text-leave" />, word: "Failed" },
};

const time = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);

/** Seconds since `from`, counting up. */
function Elapsed({ from }: { from: number }) {
  const [now, setNow] = useState(from);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return <>{time(Math.max(0, Math.round((now - from) / 1000)))}</>;
}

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
          <TraceTitle>{running ? "Thinking" : `Thought for ${time(Math.max(1, step.seconds))}`}</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      {/* Reversed while it runs, so the newest words stay in view. */}
      <TraceCollapsibleContent className={`max-h-48 overflow-y-auto text-[13px] ${running ? "flex flex-col-reverse" : ""}`}>
        <div className="whitespace-pre-wrap">{step.text.trim()}</div>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

const Steps = ({ steps }: { steps: Task["steps"] }) => (
  <Trace>{steps.map((s) => (s.role === "tool" ? <Source key={s.id} call={s.call} /> : <Thinking key={s.id} step={s} />))}</Trace>
);

export function Progress({ steps, live }: { steps: Step[]; live: boolean }) {
  const [open, setOpen] = useState<boolean>();
  const tasks = toTasks(steps);
  const phases = tasks.flatMap((t) => (t.phase ? [t.phase] : []));
  const calls = steps.flatMap((s) => (s.role === "tool" ? [s.call] : []));
  const failed = calls.filter((c) => c.status === "error").length;
  const end = phases.at(-1)?.end;
  const seconds = phases.length && end ? Math.round((end - phases[0].startedAt) / 1000) : 0;
  const status = live ? "active" : phases.at(-1)?.status ?? "complete";
  const title = {
    active: phases.at(-1)?.title ?? "Starting",
    complete: calls.length ? `Checked ${calls.length} ${calls.length === 1 ? "source" : "sources"}` : "No new sources read",
    stopped: "Stopped",
    error: "Did not finish",
  }[status];

  return (
    // Not read out line by line: it changes many times a second. The page announces each phase instead.
    <Collapsible aria-live="off" open={open ?? live} onOpenChange={setOpen} className="overflow-hidden rounded-xl border bg-card shadow-card">
      <CollapsibleTrigger className="group flex min-h-11 w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
        <span className="shrink-0 [&_svg]:size-4" aria-hidden>{MARK[status].icon}</span>
        <span className={`min-w-0 truncate font-medium ${live ? "shimmer" : ""}`}>{title}</span>
        {!live && failed > 0 && <span className="shrink-0 text-xs text-leave">{failed} could not be read</span>}
        <span className="ml-auto shrink-0 text-xs text-ink-2 tabular-nums">{live && phases.length ? <Elapsed from={phases[0].startedAt} /> : seconds > 0 && time(seconds)}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-ink-3 transition-transform group-aria-expanded:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="overflow-hidden [--radix-accordion-content-height:var(--radix-collapsible-content-height)] data-open:animate-accordion-down data-closed:animate-accordion-up">
        <ol className="border-t px-4 py-3.5">
          {tasks.map(({ id, phase, steps: own }) => (phase ? (
            <li key={id} aria-current={phase.status === "active" ? "step" : undefined} className="relative pb-4 pl-6.5 last:pb-0 not-last:before:absolute not-last:before:top-5.5 not-last:before:bottom-0.5 not-last:before:left-[7.5px] not-last:before:w-px not-last:before:bg-line-strong">
              <span aria-hidden className="absolute top-0.5 left-0 [&_svg]:size-4">{MARK[phase.status].icon}</span>
              <p className={`text-sm leading-5 ${phase.status === "active" ? "font-medium" : ""}`}>{phase.title}<span className="sr-only">: {MARK[phase.status].word}</span></p>
              {own.length > 0 && <div className="mt-2"><Steps steps={own} /></div>}
            </li>
          ) : <li key={id}><Steps steps={own} /></li>))}
        </ol>
      </CollapsibleContent>
    </Collapsible>
  );
}
