// The lines of an RCA chat as the page shows them, and how saved messages become them.
import type { Citation } from "../citations";
import type { FoundView } from "../found";
import type { RcaMessage } from "../queries";
import type { Summary } from "../summary";

export type Call = { id: string; label: string; queryPreview: string; status: "running" | "ok" | "empty" | "error"; ref?: string; error?: string };
export type SummaryLine = { caseId: number; summary: Summary; found?: FoundView };
export type Line = { id: string } & (
  | { role: "tl"; body: string; isResult?: boolean }
  | { role: "tool"; call: Call }
  /** The task being worked on, and the thinking: shown while the page is open, not saved. */
  | { role: "phase"; title: string; status: "active" | "complete" | "stopped" | "error"; startedAt: number; end?: number }
  | { role: "thinking"; text: string; running: boolean; startedAt: number; seconds: number }
  | { role: "agent"; body: string; citations?: Citation[] }
  | ({ role: "summary" } & SummaryLine)
);

export type Step = Extract<Line, { role: "phase" | "tool" | "thinking" }>;
export type Phase = Extract<Line, { role: "phase" }>;
export type Task = { id: string; phase?: Phase; steps: Exclude<Step, Phase>[] };

/** Ends the running phase, thinking and reads. */
export function closeSteps(lines: Line[], status: "complete" | "stopped" | "error", now: number): Line[] {
  return lines.map((l): Line => {
    if (l.role === "phase" && l.status === "active") return { ...l, status, end: now };
    if (l.role === "thinking" && l.running) return { ...l, running: false };
    if (l.role === "tool" && l.call.status === "running" && status !== "complete") return { ...l, call: { ...l.call, status: "error", error: "Stopped" } };
    return l;
  });
}

/** Moves on to a phase. The same one announced twice (a summary that had to be written again) stays one task. */
export function startPhase(lines: Line[], title: string, id: string, now: number): Line[] {
  if (lines.some((l) => l.role === "phase" && l.status === "active" && l.title === title)) return lines;
  return [...closeSteps(lines, "complete", now), { id, role: "phase", title, status: "active", startedAt: now }];
}

/** Each phase with what was read and thought in it. A saved chat has no phases, so its reads are one untitled task. */
export function toTasks(steps: Step[]): Task[] {
  const out: Task[] = [];
  for (const s of steps) {
    if (s.role === "phase") out.push({ id: s.id, phase: s, steps: [] });
    else if (out.length) out.at(-1)!.steps.push(s);
    else out.push({ id: s.id, steps: [s] });
  }
  return out;
}

export function toLines(messages: RcaMessage[]): Line[] {
  return messages.flatMap((m): Line[] => {
    const id = String(m.id);
    const meta = m.metadata as { kind?: string; label?: string; queryPreview?: string; error?: string; citations?: Citation[] } & Partial<SummaryLine>;
    if (m.role === "tl") return [{ id, role: "tl", body: m.body, isResult: meta.kind === "sql_result" }];
    if (m.role === "tool") {
      return [{ id, role: "tool", call: {
        id, label: meta.label ?? m.toolName ?? "", queryPreview: meta.queryPreview ?? m.body, status: (m.toolStatus as Call["status"]) ?? "ok",
        ref: m.sourceRef ?? undefined, error: meta.error,
      } }];
    }
    if (m.role !== "agent") return [];
    if (meta.kind === "rca_summary" && meta.summary && meta.caseId) return [{ id, role: "summary", caseId: meta.caseId, summary: meta.summary, found: meta.found }];
    // Write-ups from before the summary was split into parts show as their text.
    return [{ id, role: "agent", body: m.body, citations: meta.citations }];
  });
}
