// Route /rca/[id]: saved RCA record showing the write-up, interactive node-of-cards graph, timeline, sources, and evidence.
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { buttonClass } from "@/core/ui/Button";
import { requireSession } from "@/core/auth";
import { BREAK_POINT_LABEL, CAUSE_LABEL, JOURNEY_LABEL, OUTCOME_LABEL, PATTERN_LABEL } from "@/modules/rca/framework";
import { when } from "@/modules/rca/dates";
import { graphFromLegacyTree, RcaGraphSchema } from "@/modules/rca/graph";
import { NodeGraph } from "@/modules/rca/components/NodeGraph";
import { LinkButton, RichText } from "@/modules/rca/components/RichText";
import type { TreeNode } from "@/modules/rca/tree";
import { getCaseDetail, listEvidence, listMessages } from "@/modules/rca/queries";
import { Tag } from "@/core/ui/Tag";

export const dynamic = "force-dynamic";

export default async function RcaRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const record = await getCaseDetail(Number(id), session.name);
  if (!record) notFound();

  const [evidence, messages] = await Promise.all([listEvidence(record.sessionId), listMessages(record.sessionId)]);
  const tree = (record.tree ?? null) as TreeNode | null;
  const parsedGraph = RcaGraphSchema.safeParse(record.graph);
  const graph = parsedGraph.success && parsedGraph.data.nodes.length
    ? parsedGraph.data
    : graphFromLegacyTree(tree, {
        cause: record.cause,
        action: record.action,
        actionOwner: record.actionOwner,
        problem: record.problem,
      });

  const timeline = (record.timeline ?? []) as { at: string; source: string; ref: string; what: string }[];
  const sources = (record.sources ?? []) as { source: string; status: string; ref: string; note: string }[];
  const tools = messages.filter((m) => m.role === "tool");

  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="pb-5 pt-4 md:pt-5">
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/rca" className={buttonClass("ghost", undefined, "sm")}>
            <ArrowLeft aria-hidden className="size-3.5" /> All analyses
          </Link>
          <Link href={`/rca?session=${record.sessionId}`} className={buttonClass("secondary", undefined, "sm")}>
            <MessageSquare aria-hidden className="size-3.5" /> Continue in chat
          </Link>
        </div>
        <h1 className="display mt-2 text-[48px] md:text-[44px]">
          {record.caseKey || record.problem?.slice(0, 60) || "Untitled case"}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Tag>{JOURNEY_LABEL[record.journey as keyof typeof JOURNEY_LABEL] ?? record.journey ?? "Unknown journey"}</Tag>
          <Tag>{BREAK_POINT_LABEL[record.breakPoint as keyof typeof BREAK_POINT_LABEL] ?? record.breakPoint ?? "No break point"}</Tag>
          <Tag>{CAUSE_LABEL[record.cause as keyof typeof CAUSE_LABEL] ?? record.cause ?? "Not established"}</Tag>
          <Tag>{OUTCOME_LABEL[record.outcome as keyof typeof OUTCOME_LABEL] ?? record.outcome ?? "Unknown"}</Tag>
          {record.patternTags.map((p) => <Tag key={p}>{PATTERN_LABEL[p as keyof typeof PATTERN_LABEL] ?? p}</Tag>)}
          {record.confirmedBy && <Tag>confirmed by {record.confirmedBy}</Tag>}
        </div>
        {record.problem && <p className="mt-3 max-w-[80ch] text-sm">{record.problem}</p>}
      </header>

      {graph.nodes.length > 0 && (
        <section className="mb-5 rounded-[14px] border border-line bg-surface p-5">
          <h2 className="mb-3 text-sm font-semibold">How it happened</h2>
          <NodeGraph graph={graph} />
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-[14px] border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Write-up</h2>
          {record.writeup ? (
            <div className="mt-3"><RichText text={record.writeup} className="text-sm leading-6 text-ink" /></div>
          ) : (
            <p className="mt-2 text-sm text-ink-2">{record.problem || "No write-up saved."}</p>
          )}
        </section>

        <section className="rounded-[14px] border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">The record</h2>
          <dl className="mt-3 grid gap-2 text-sm">
            {[
              ["Expected", record.expected],
              ["Actual", record.actual],
              ["Why it broke", record.breakReason],
              ["What made it escalate", record.escalationTrigger],
              ["Action", record.action],
              ["Owner", record.actionOwner],
              ["Due", record.actionDue ?? ""],
              ["Confidence", record.confidence ? `${record.confidence} — ${record.confidenceReason}` : ""],
            ].map(([label, value]) => (
              <div key={label} className="grid grid-cols-[150px_minmax(0,1fr)] gap-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-2">{label}</dt>
                <dd>{value || <span className="text-ink-2">—</span>}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="mt-5 rounded-[14px] border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">Timeline</h2>
        {timeline.length ? (
          <ol className="mt-3 space-y-2">
            {timeline.map((t, i) => (
              <li key={i} className="grid grid-cols-[150px_minmax(0,1fr)] gap-2 text-sm">
                <span className="text-xs text-ink-2">{when(t.at)}</span>
                <span>
                  {t.what}
                  {t.ref && <LinkButton href={t.ref} label={t.source} />}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-ink-2">No timeline was saved with this record.</p>
        )}
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="rounded-[14px] border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Sources</h2>
          {sources.length ? (
            <ul className="mt-3 space-y-1 text-sm">
              {sources.map((s, i) => (
                <li key={i} className="flex items-center gap-2">
                  <Tag kind={s.status === "ok" ? "edited" : s.status === "empty" ? "neutral" : "leave"}>{s.status}</Tag>
                  <span>{s.source}</span>
                  {s.note && <span className="text-xs text-ink-2">{s.note}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-2">No source list was saved with this record.</p>
          )}
          {tools.length > 0 && (
            <>
              <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-2">Tools that ran</h3>
              <ul className="mt-1 space-y-1 text-xs text-ink-2">
                {tools.map((t) => (
                  <li key={t.id} className="flex items-center gap-2">
                    <span className="font-mono">{t.toolName}</span>
                    <Tag kind={t.toolStatus === "ok" ? "edited" : t.toolStatus === "empty" ? "neutral" : "leave"}>{t.toolStatus}</Tag>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="rounded-[14px] border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Evidence the TL attached</h2>
          {evidence.length ? (
            <ul className="mt-3 space-y-3">
              {evidence.map((e) => (
                <li key={e.id} className="text-sm">
                  <div className="flex items-center gap-2">
                    <Tag kind="neutral">{e.kind}</Tag>
                    <span>{e.title || "Untitled"}</span>
                  </div>
                  {e.body && <p className="mt-1 whitespace-pre-wrap text-ink-2">{e.body}</p>}
                  {e.ref && <LinkButton href={e.ref} />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-2">No evidence was attached to this case.</p>
          )}
        </section>
      </div>
    </div>
  );
}
