"use client";

// The message log of one case: every stored reply, with search, a filter per thread (main and sub threads) and a filter per
// person, so "who said what, and where" is one click. Each message has a button that opens it in Slack.
import { useMemo, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import { cn } from "@/core/ui/cn";
import { fmtWhen, slackLink } from "../format";
import { makeMatcher } from "../search";
import type { CaseDetail } from "../queries";

const chip = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold transition-colors";
const on = "border-ink bg-ink text-surface";
const off = "border-line bg-surface text-ink-2 hover:bg-sunken";

export function MessageLog({ messages, threads, people }: { messages: CaseDetail["messages"]; threads: CaseDetail["threads"]; people: CaseDetail["people"] }) {
  const [q, setQ] = useState("");
  const [thread, setThread] = useState<number | null>(null);
  const [person, setPerson] = useState<string | null>(null);
  const threadOf = useMemo(() => new Map(threads.map((t) => [t.id, t])), [threads]);
  const shown = useMemo(() => {
    const ok = makeMatcher(q);
    return messages.filter((m) => (thread === null || m.threadId === thread) && (person === null || m.author === person) && ok(`${m.author} ${m.text}`));
  }, [messages, q, thread, person]);
  const many = threads.length > 1;
  const filtered = q !== "" || thread !== null || person !== null;

  return (
    <section className="space-y-3 pb-6">
      <h2 className="text-sm font-semibold">Message log</h2>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this case: a word, a name, or regex like refund|reversal" aria-label="Search messages"
          className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm outline-none focus:border-brand-600" />
      </label>

      {many && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by thread">
          <span className="text-xs font-semibold text-ink-3">Thread</span>
          <button className={cn(chip, thread === null ? on : off)} onClick={() => setThread(null)}>All</button>
          {threads.map((t) => (
            <button key={t.id} className={cn(chip, thread === t.id ? on : off)} onClick={() => setThread(thread === t.id ? null : t.id)} aria-pressed={thread === t.id}>
              {t.label} · #{t.channelName ?? t.channelId}<span className="font-normal opacity-70">{t.messages}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by person">
        <span className="text-xs font-semibold text-ink-3">People ({people.length})</span>
        {people.map((p) => (
          <button key={p.name} className={cn(chip, person === p.name ? on : off)} onClick={() => setPerson(person === p.name ? null : p.name)} aria-pressed={person === p.name}>
            {p.name}<span className="font-normal opacity-70">{p.count}</span>
          </button>
        ))}
      </div>

      {filtered && <p className="text-xs text-ink-3">{shown.length} of {messages.length} messages</p>}
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {shown.length === 0 && <li className="p-4 text-sm text-ink-3">No message matches.</li>}
        {shown.map((m) => {
          const t = threadOf.get(m.threadId);
          return (
            <li key={m.id} className="space-y-1 p-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
                <button className="font-semibold text-ink hover:underline" onClick={() => setPerson(person === m.author ? null : m.author)} title="Show only this person">{m.author}</button>
                <span>{fmtWhen(m.postedAt)}</span>
                {many && t && <span className="rounded-full bg-sunken px-2 py-0.5 font-semibold text-ink-2">{t.label}</span>}
                {!m.live ? <span>earlier in thread</span>
                  : m.alertStatus === "sent" ? <span>alert sent to TL channel</span>
                  : m.alertStatus === "skipped" ? <span>no alert (not a VIP)</span>
                  : m.alertStatus === "failed" ? <span className="font-semibold text-leave">alert failed: {m.alertError}</span>
                  : <span>alert pending</span>}
                {t && <a href={slackLink(t, m.ts)} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 font-semibold text-ink-2 hover:bg-sunken"><ExternalLink className="size-3" />Open in Slack</a>}
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">{m.text}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
