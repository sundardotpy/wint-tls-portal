// Route /rca: chat-first RCA workspace with collapsible session history and resumable ?session=<id>.
import { requireSession } from "@/core/auth";
import { getSessionDetail, listSessions } from "@/modules/rca/queries";
import { Workspace } from "@/modules/rca/components/Workspace";
import type { Draft, Line } from "@/modules/rca/components/types";

export const dynamic = "force-dynamic";

export default async function RcaPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const session = await requireSession();
  const sp = await searchParams;
  const requestedId = sp.session ? Number(sp.session) : null;

  const [sessions, detail] = await Promise.all([
    listSessions(session.name, 40),
    requestedId && Number.isInteger(requestedId) ? getSessionDetail(requestedId, session.name) : Promise.resolve(null),
  ]);

  let initialLines: Line[] = [];
  if (detail) {
    initialLines = detail.messages.flatMap((m): Line[] => {
      if (m.role === "tl") return [{ id: m.id, role: "user", body: m.body }];
      if (m.role === "tool") {
        const meta = m.metadata as { label?: string; queryPreview?: string; error?: string };
        return [{
          id: m.id, role: "tool", tool: m.toolName ?? "", label: meta.label,
          queryPreview: meta.queryPreview ?? m.body,
          status: (m.toolStatus as Line["status"]) ?? "ok",
          ref: m.sourceRef ?? undefined, error: meta.error,
        }];
      }
      if (m.role === "agent") {
        const meta = m.metadata as {
          kind?: string; card?: Line["promptCard"]; caseId?: number;
          confidence?: string; confidenceReason?: string; writeup?: string;
          draft?: Draft; graph?: NonNullable<Line["published"]>["graph"];
          timeline?: NonNullable<Line["published"]>["timeline"];
          found?: NonNullable<Line["published"]>["found"];
        };
        if (meta.kind === "prompt_card" && meta.card) {
          return [{ id: m.id, role: "agent", body: m.body, promptCard: meta.card, answered: true }];
        }
        if (meta.kind === "rca_published" && meta.caseId && meta.draft && meta.graph) {
          return [{
            id: m.id, role: "agent",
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
          }];
        }
        return [{ id: m.id, role: "agent", body: m.body }];
      }
      return [];
    });
    const last = initialLines[initialLines.length - 1];
    if (last?.role === "agent" && last.promptCard) last.answered = false;
  }

  return (
    <div className="px-5 pb-6 md:px-8">
      <header className="pb-4 pt-4 md:pt-5">
        <h1 className="display text-[48px] md:text-[44px]">RCA</h1>
        <p className="mt-1.5 max-w-[72ch] text-sm text-ink-2">
          Conduct a root cause analysis for an issue with all relevant data
        </p>
      </header>

      <Workspace
        initialSessions={sessions}
        initialSessionId={detail?.session.id ?? null}
        initialLines={initialLines}
        initialEvidence={detail?.evidence ?? []}
        initialConfirmedCaseId={detail?.activeCase?.confirmedAt ? detail.activeCase.id : null}
      />
    </div>
  );
}
