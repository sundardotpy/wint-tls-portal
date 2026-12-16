// Route /rca/[id]: one saved RCA record - the timeline, the cause tree, the sources and the evidence behind it.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/core/auth";
import { BREAK_POINT_LABEL, CAUSE_LABEL, JOURNEY_LABEL, OUTCOME_LABEL, PATTERN_LABEL, TREE_STATE_LABEL } from "@/modules/rca/framework";
import { when } from "@/modules/rca/dates";
import { CauseTree } from "@/modules/rca/components/Tree";
import type { TreeNode } from "@/modules/rca/components/types";
import { getCaseDetail, listEvidence, listMessages } from "@/modules/rca/queries";
import { Tag } from "@/core/ui/Tag";

export const dynamic = "force-dynamic";

export default async function RcaRecordPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const record = await getCaseDetail(Number(id));
  if (!record) notFound();

  const [evidence, messages] = await Promise.all([listEvidence(record.sessionId), listMessages(record.sessionId)]);
  const tree = (record.tree ?? null) as TreeNode | null;
  const timeline = (record.timeline ?? []) as { at: string; source: string; ref: string; what: string }[];
  const sources = (record.sources ?? []) as { source: string; status: string; ref: string; note: string }[];
  const tools = messages.filter((m) => m.role === "tool");

  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="pb-5 pt-4 md:pt-5">
        <Link href="/rca" className="text-xs text-ink-2 underline">← All analyses</Link>
        <h1 className="display mt-2 text-[40px] md:text-[38px]">
          {record.caseKey || record.problem?.slice(0, 60) || "Untitled case"}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Tag kind="neutral">{JOURNEY_LABEL[record.journey as keyof typeof JOURNEY_LABEL] ?? record.journey ?? "Unknown journey"}</Tag>
          <Tag kind="neutral">{BREAK_POINT_LABEL[record.breakPoint as keyof typeof BREAK_POINT_LABEL] ?? record.breakPoint ?? "No break point"}</Tag>
          <Tag kind="leave">{CAUSE_LABEL[record.cause as keyof typeof CAUSE_LABEL] ?? record.cause ?? "Not established"}</Tag>
          <Tag kind="neutral">{OUTCOME_LABEL[record.outcome as keyof typeof OUTCOME_LABEL] ?? record.outcome ?? "Unknown"}</Tag>
          {record.patternTags.map((p) => <Tag key={p} kind="edited">{PATTERN_LABEL[p as keyof typeof PATTERN_LABEL] ?? p}</Tag>)}
          {record.confirmedBy && <Tag kind="tl">confirmed by {record.confirmedBy}</Tag>}
        </div>
        {record.problem && <p className="mt-3 max-w-[80ch] text-sm">{record.problem}</p>}
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-[18px] border border-line bg-surface p-5">
          <h2 className="text-sm font-semibold">Where it broke</h2>
          {tree ? (
            <div className="mt-3"><CauseTree node={tree} /></div>
          ) : (
            <p className="mt-2 text-sm text-ink-2">No tree was saved with this record.</p>
          )}
        </section>

        <section className="rounded-[18px] border border-line bg-surface p-5">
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

      <section className="mt-5 rounded-[18px] border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold">Timeline</h2>
        {timeline.length ? (
          <ol className="mt-3 space-y-2">
            {timeline.map((t, i) => (
              <li key={i} className="grid grid-cols-[150px_minmax(0,1fr)] gap-2 text-sm">
                <span className="text-xs text-ink-2">{when(t.at)}</span>
                <span>
                  {t.what}
                  {t.ref && <a href={t.ref} target="_blank" rel="noreferrer" className="ml-2 text-xs text-brand-700 underline">{t.source}</a>}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-ink-2">No timeline was saved with this record.</p>
        )}
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="rounded-[18px] border border-line bg-surface p-5">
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

        <section className="rounded-[18px] border border-line bg-surface p-5">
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
                  {e.ref && <a href={e.ref} target="_blank" rel="noreferrer" className="text-xs text-brand-700 underline">{e.ref}</a>}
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
