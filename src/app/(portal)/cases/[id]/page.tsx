// Route /cases/[id]: one escalated case. Banner when a VIP replied (Mark handled), Robylon ticket and Slack thread
// links, priority, the saved summary with its Run button, the threads, and the message log with each alert's status.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ExternalLink, Hash, Mail, Phone, Timer } from "lucide-react";
import { getCase } from "@/modules/cases/queries";
import { fmtWhen, slackLink } from "@/modules/cases/format";
import { MessageLog } from "@/modules/cases/components/MessageLog";
import { AutoRefresh } from "@/modules/cases/components/AutoRefresh";
import { AddThreadModal, CasePriority, HandledButton, MakeMainButton, RenameForm, StatusButton, SummaryPanel, TicketLinkForm } from "@/modules/cases/components/CaseForms";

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
          <h2 className="text-sm font-semibold">Threads ({c.threads.length})</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {c.threads.map((t, i) => (
              <li key={t.id} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-ink px-2.5 py-1 font-semibold text-surface">{t.label}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-ink-2"><Hash className="size-3.5" />{t.channelName ?? t.channelId}</span>
                  <span className="text-ink-3">{t.messages} message{t.messages === 1 ? "" : "s"} · added by {t.addedBy}</span>
                </div>
                {t.firstText && <p className="line-clamp-3 text-[13px] text-ink-2"><span className="font-semibold text-ink">{t.firstAuthor}</span>{t.firstAt ? ` · ${fmtWhen(t.firstAt)}` : ""}: {t.firstText}</p>}
                <div className="mt-auto flex flex-wrap items-start gap-2">
                  <a href={slackLink(t)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 w-fit items-center gap-2 rounded-xl border border-line-strong bg-canvas px-4 text-sm font-semibold hover:bg-sunken"><ExternalLink className="size-4" />Open in Slack</a>
                  {i > 0 && <MakeMainButton caseId={c.id} threadId={t.id} />}
                </div>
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

        <MessageLog messages={c.messages} threads={c.threads} people={c.people} />
      </div>
    </>
  );
}
