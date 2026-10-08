// Route /cases/[id]: one escalated case. Banner when a VIP replied (Mark handled), Robylon ticket and Slack thread
// links, priority, the saved summary with its Run button, the threads, and the message log with each alert's status.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ArrowUpRight, ExternalLink, Hash, Mail, Phone, Timer } from "lucide-react";
import { getCase } from "@/modules/cases/queries";
import { fmtWhen, readable } from "@/modules/cases/format";
import { AutoRefresh } from "@/modules/cases/components/AutoRefresh";
import { AddThreadModal, CasePriority, HandledButton, RenameForm, StatusButton, SummaryPanel, TicketLinkForm } from "@/modules/cases/components/CaseForms";

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const c = Number.isInteger(id) ? await getCase(id) : null;
  if (!c) notFound();
  return (
    <>
      <AutoRefresh />
      <header className="px-5 pb-2 pt-4 md:px-8 md:pt-5">
        <Link href="/cases" className="mb-2 inline-flex items-center gap-1 text-[13px] text-ink-3 hover:text-ink"><ArrowLeft className="size-4" />All cases</Link>
        <h1 className="display text-[36px] leading-tight md:text-[40px]">{c.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-2">
          <span>{c.status === "open" ? "Open" : "Closed"} · started by {c.createdBy}</span>
          <span className="inline-flex items-center gap-1"><Timer className="size-3.5" />{c.status === "open" ? "Pending" : "Took"} {c.pendingFor}</span>
          {c.mobile && <span className="inline-flex items-center gap-1"><Phone className="size-3.5" />{c.mobile}</span>}
          {c.email && <span className="inline-flex items-center gap-1"><Mail className="size-3.5" />{c.email}</span>}
          {!c.mobile && !c.email && <span className="text-ink-3">No customer number or email found in the thread yet</span>}
        </div>
      </header>
      <div className="space-y-6 px-5 pt-3 md:px-8">
        {c.needsAction && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-late bg-late-bg p-3 text-late">
            <AlertTriangle className="size-5 shrink-0" />
            <p className="mr-auto text-sm font-semibold">A VIP replied in this case. Action needed.</p>
            <HandledButton caseId={c.id} />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {c.ticketUrl && <a href={c.ticketUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-brand hover:opacity-90"><ExternalLink className="size-4" />Open Robylon ticket</a>}
          {c.status === "open" && <AddThreadModal caseId={c.id} />}
          <StatusButton caseId={c.id} status={c.status} />
          <span className="ml-auto"><CasePriority caseId={c.id} value={c.priority} /></span>
        </div>

        <SummaryPanel caseId={c.id} summary={c.summary} />

        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Threads</h2>
          <ul className="space-y-1.5">
            {c.threads.map((t) => (
              <li key={t.id}>
                <a href={`https://slack.com/app_redirect?channel=${t.channelId}&message_ts=${t.threadTs}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[13px] text-brand-600 hover:underline">
                  <Hash className="size-3.5" />{t.channelName ?? t.channelId} · added by {t.addedBy}<ArrowUpRight className="size-3.5" />
                </a>
              </li>
            ))}
          </ul>
          <details className="text-[13px] text-ink-2">
            <summary className="cursor-pointer select-none font-semibold">Rename case</summary>
            <div className="pt-2"><RenameForm caseId={c.id} title={c.title} /></div>
          </details>
          <details className="text-[13px] text-ink-2">
            <summary className="cursor-pointer select-none font-semibold">{c.ticketUrl ? "Change Robylon ticket link" : "Add Robylon ticket link"}</summary>
            <div className="pt-2"><TicketLinkForm caseId={c.id} url={c.ticketUrl} /></div>
          </details>
        </section>

        <section className="space-y-3 pb-6">
          <h2 className="text-sm font-semibold">Message log</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {c.messages.map((m) => (
              <li key={m.id} className="space-y-1 p-3">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-3">
                  <span className="font-semibold text-ink">{m.author}</span><span>{fmtWhen(m.postedAt)}</span>
                  {!m.live ? <span>earlier in thread</span>
                    : m.alertStatus === "sent" ? <span>alert sent to TL channel</span>
                    : m.alertStatus === "skipped" ? <span>no alert (not a VIP)</span>
                    : m.alertStatus === "failed" ? <span className="font-semibold text-leave">alert failed: {m.alertError}</span>
                    : <span>alert pending</span>}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{readable(m.body)}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
