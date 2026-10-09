"use client";
// Client forms for cases: the Track case dialog, add thread, priority picker, rename, Robylon link, the summary panel
// with Run summary now, Mark handled and Close.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Loader2, Play, Plus, X } from "lucide-react";
import { cn } from "@/core/ui/cn";
import { addSupportingThread, createCase, markHandled, makeMainThread, renameCase, runSummary, setCaseStatus, setPriority, setTicketUrl } from "../actions";
import { fmtWhen } from "../format";
import { Modal } from "./Modal";

export type Priority = "low" | "medium" | "high" | "urgent";
export const PRIORITIES: { id: Priority; label: string }[] = [{ id: "low", label: "Low" }, { id: "medium", label: "Medium" }, { id: "high", label: "High" }, { id: "urgent", label: "Urgent" }];
export const PRIORITY_CLASS: Record<Priority, string> = { low: "bg-sunken text-ink-3", medium: "bg-sunken text-ink-2", high: "bg-late-bg text-late", urgent: "bg-leave-bg text-leave" };

const input = "h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand-600";
const primary = "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-on-brand transition-opacity hover:opacity-90 disabled:opacity-50";
const ghost = "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl border border-line px-3 text-[13px] font-semibold text-ink-2 transition-colors hover:bg-sunken disabled:opacity-50";

type R = { ok: true; message?: string; caseId?: number } | { ok: false; error: string };
function useRun() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (f: () => Promise<R>, then?: (r: { message?: string; caseId?: number }) => void) =>
    start(async () => {
      const r = await f();
      setMsg(r.ok ? (r.message ? { ok: true, text: r.message } : null) : { ok: false, text: r.error });
      if (r.ok) then?.(r);
    });
  return { pending, msg, run };
}
const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => (m ? <p role="status" className={cn("text-[13px]", m.ok ? "text-ink-3" : "text-leave")}>{m.text}</p> : null);
const Label = ({ children }: { children: React.ReactNode }) => <span className="mb-1.5 block text-xs font-semibold text-ink-2">{children}</span>;

export function PriorityPicker({ value, onPick, disabled }: { value: Priority; onPick: (p: Priority) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Priority" className="inline-flex gap-1 rounded-xl bg-sunken p-1">
      {PRIORITIES.map((p) => (
        <button key={p.id} type="button" role="radio" aria-checked={value === p.id} disabled={disabled} onClick={() => onPick(p.id)}
          className={cn("h-8 rounded-lg px-3 text-[13px] font-semibold transition-colors disabled:opacity-60", value === p.id ? "bg-surface text-ink shadow-sm" : "text-ink-3 hover:text-ink")}>{p.label}</button>
      ))}
    </div>
  );
}

/** Priority on an existing case: saves as soon as it is picked. */
export function CasePriority({ caseId, value }: { caseId: number; value: Priority }) {
  const router = useRouter();
  const { pending, run } = useRun();
  return <PriorityPicker value={value} disabled={pending} onPick={(p) => run(() => setPriority(caseId, p), () => router.refresh())} />;
}

/** The "Track case" dialog: main thread, sub threads, Robylon ticket, priority. */
export function TrackCaseModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [main, setMain] = useState(""), [subs, setSubs] = useState<string[]>([]), [ticket, setTicket] = useState(""), [priority, setPrio] = useState<Priority>("medium");
  const { pending, msg, run } = useRun();
  return (
    <Modal open={open} onOpenChange={setOpen} title="Track a case" description="Paste the Slack links. The bot reads the whole thread, finds the customer's number and email, and names the case."
      trigger={<button className={primary}><Plus className="size-4" />Track case</button>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(() => createCase({ main, subs, ticketUrl: ticket, priority }), (r) => { setOpen(false); router.push(`/cases/${r.caseId}`); }); }}>
        <label className="block"><Label>Main Slack thread</Label><input className={cn(input, "w-full")} placeholder="https://wint-wealth.slack.com/archives/…" value={main} onChange={(e) => setMain(e.target.value)} required autoFocus /></label>
        <div>
          <Label>Sub threads (optional, other channels)</Label>
          <div className="space-y-2">
            {subs.map((s, i) => (
              <div key={i} className="flex gap-2">
                <input className={input} placeholder="Slack link" aria-label={`Sub thread ${i + 1}`} value={s} onChange={(e) => setSubs(subs.map((x, j) => (j === i ? e.target.value : x)))} />
                <button type="button" aria-label="Remove sub thread" onClick={() => setSubs(subs.filter((_, j) => j !== i))} className="flex size-10 shrink-0 items-center justify-center rounded-xl text-ink-3 hover:bg-sunken"><X className="size-4" /></button>
              </div>
            ))}
            {subs.length < 10 && <button type="button" onClick={() => setSubs([...subs, ""])} className={ghost}><Plus className="size-4" />Add sub thread</button>}
          </div>
        </div>
        <label className="block"><Label>Robylon ticket link (optional)</Label><input className={cn(input, "w-full")} placeholder="https://…" value={ticket} onChange={(e) => setTicket(e.target.value)} /></label>
        <div><Label>Priority</Label><PriorityPicker value={priority} onPick={setPrio} /></div>
        <Msg m={msg} />
        <div className="flex justify-end"><button className={primary} disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}Track case</button></div>
      </form>
    </Modal>
  );
}

export function AddThreadModal({ caseId }: { caseId: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState("");
  const { pending, msg, run } = useRun();
  return (
    <Modal open={open} onOpenChange={setOpen} title="Add a thread" description="Another Slack thread about the same customer, in any channel the bot is in. Its earlier messages are pulled in too."
      trigger={<button className={ghost}><Plus className="size-4" />Add thread</button>}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => addSupportingThread(caseId, link), () => { setLink(""); setOpen(false); router.refresh(); }); }}>
        <input className={cn(input, "w-full")} placeholder="Slack link" aria-label="Slack thread link" value={link} onChange={(e) => setLink(e.target.value)} required autoFocus />
        <Msg m={msg} />
        <div className="flex justify-end"><button className={primary} disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}Add thread</button></div>
      </form>
    </Modal>
  );
}

export function MakeMainButton({ caseId, threadId }: { caseId: number; threadId: number }) {
  const router = useRouter();
  const { pending, msg, run } = useRun();
  return (
    <span className="inline-flex flex-col gap-1">
      <button className={ghost} disabled={pending} onClick={() => run(() => makeMainThread(caseId, threadId), () => router.refresh())} title="Make this the main thread; the current main thread becomes a sub thread">
        {pending && <Loader2 className="size-4 animate-spin" />}Make main thread
      </button>
      <Msg m={msg} />
    </span>
  );
}

export function RenameForm({ caseId, title }: { caseId: number; title: string }) {
  const router = useRouter();
  const [v, setV] = useState(title);
  const { pending, msg, run } = useRun();
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => renameCase(caseId, v), () => router.refresh()); }}>
      <div className="flex gap-2">
        <input className={input} value={v} onChange={(e) => setV(e.target.value)} aria-label="Case title" maxLength={120} />
        <button className={ghost} disabled={pending || v.trim() === title || v.trim().length < 3}>Save</button>
      </div>
      <Msg m={msg} />
    </form>
  );
}

export function TicketLinkForm({ caseId, url }: { caseId: number; url: string | null }) {
  const router = useRouter();
  const [v, setV] = useState(url ?? "");
  const { pending, msg, run } = useRun();
  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => setTicketUrl(caseId, v), () => router.refresh()); }}>
      <div className="flex gap-2">
        <input className={input} placeholder="Robylon ticket link" value={v} onChange={(e) => setV(e.target.value)} aria-label="Robylon ticket link" />
        <button className={ghost} disabled={pending || v.trim() === (url ?? "")}>Save</button>
      </div>
      <Msg m={msg} />
    </form>
  );
}

/** The latest saved summary, always shown, with the Run button and a quiet hint when new messages have arrived since. */
export function SummaryPanel({ caseId, summary }: { caseId: number; summary: { happened: string; rootCause: string | null; pending: string[]; unanswered: string[]; at: string; by: string | null; newMessages: number } | null }) {
  const router = useRouter();
  const { pending, msg, run } = useRun();
  const n = summary?.newMessages ?? 0;
  return (
    <section className="space-y-3 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-sm font-semibold">Summary</h2>
        {summary && <span className="text-xs text-ink-3">{fmtWhen(summary.at)}{summary.by ? ` by ${summary.by}` : ""}</span>}
      </div>
      {summary ? (
        <>
          <p className="text-sm leading-relaxed">{summary.happened}</p>
          <div>
            <p className="text-xs font-semibold text-ink-3">Root cause</p>
            <p className="text-sm">{summary.rootCause ?? <span className="text-ink-3">Not identified yet</span>}</p>
          </div>
          {summary.unanswered.length > 0 && (
            <div className="rounded-xl border border-late bg-late-bg p-3 text-late">
              <p className="text-xs font-semibold">Asked but not answered ({summary.unanswered.length})</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">{summary.unanswered.map((q, i) => <li key={i}>{q}</li>)}</ul>
            </div>
          )}
          {summary.pending.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-extra">Pending</p>
              <ul className="list-disc pl-5 text-[13px] text-ink-2">{summary.pending.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </div>
          )}
        </>
      ) : <p className="text-sm text-ink-3">No summary yet.</p>}
      <div className="space-y-1">
        <button className={ghost} disabled={pending} onClick={() => run(() => runSummary(caseId), () => router.refresh())}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}Run summary now
        </button>
        {!pending && n > 0 && <p className="text-xs text-ink-3">{n} new message{n === 1 ? "" : "s"} added since this summary. Click to summarize.</p>}
        <Msg m={msg} />
      </div>
    </section>
  );
}

export function HandledButton({ caseId }: { caseId: number }) {
  const router = useRouter();
  const { pending, run } = useRun();
  return <button className={ghost} disabled={pending} onClick={() => run(() => markHandled(caseId), () => router.refresh())}><CheckCheck className="size-4" />Mark handled</button>;
}

export function StatusButton({ caseId, status }: { caseId: number; status: "open" | "closed" }) {
  const router = useRouter();
  const { pending, run } = useRun();
  return <button className={ghost} disabled={pending} onClick={() => run(() => setCaseStatus(caseId, status === "open" ? "closed" : "open"), () => router.refresh())}>{status === "open" ? "Close case" : "Reopen case"}</button>;
}
