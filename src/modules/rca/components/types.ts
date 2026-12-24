// The lines of an RCA chat as the page shows them, and how saved messages become them.
import type { FoundView } from "../found";
import type { RcaMessage } from "../queries";
import type { Summary } from "../summary";

export type Call = { id: string; label: string; queryPreview: string; status: "running" | "ok" | "empty" | "error"; ref?: string; error?: string };
export type SummaryLine = { caseId: number; summary: Summary; found?: FoundView };
export type Line = { id: string } & (
  | { role: "tl"; body: string; isResult?: boolean }
  | { role: "tool"; call: Call }
  /** Shown while the page is open; it is not saved. */
  | { role: "thinking"; text: string; running: boolean; startedAt: number; seconds: number }
  | { role: "agent"; body: string }
  | ({ role: "summary" } & SummaryLine)
);

export function toLines(messages: RcaMessage[]): Line[] {
  return messages.flatMap((m): Line[] => {
    const id = String(m.id);
    const meta = m.metadata as { kind?: string; label?: string; queryPreview?: string; error?: string } & Partial<SummaryLine>;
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
    return [{ id, role: "agent", body: m.body }];
  });
}
