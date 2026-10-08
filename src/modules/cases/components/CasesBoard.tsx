"use client";
// The cases list: search (every word may be a regex), Hide closed, and a card per case with its flags, channels,
// customer contact, pending time and buttons to the Robylon ticket and the Slack thread.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Eye, EyeOff, ExternalLink, Hash, Mail, Phone, Search, Timer } from "lucide-react";
import { cn } from "@/core/ui/cn";
import { fmtWhen } from "../format";
import { makeMatcher } from "../search";
import type { CaseRow } from "../queries";
import { PRIORITIES, PRIORITY_CLASS } from "./CaseForms";

const chip = "rounded-full px-2.5 py-1 text-[11px] font-semibold";
const slackLink = (t: { channelId: string; threadTs: string }) => `https://slack.com/app_redirect?channel=${t.channelId}&message_ts=${t.threadTs}`;

export function CasesBoard({ cases }: { cases: CaseRow[] }) {
  const [q, setQ] = useState("");
  const [hideClosed, setHideClosed] = useState(false);
  useEffect(() => { try { setHideClosed(localStorage.getItem("wtl-cases-hide-closed") === "1"); } catch {} }, []);
  const toggleClosed = () => { setHideClosed(!hideClosed); try { localStorage.setItem("wtl-cases-hide-closed", hideClosed ? "0" : "1"); } catch {} };
  const closed = cases.filter((c) => c.status === "closed").length;
  const shown = useMemo(() => { const ok = makeMatcher(q); return cases.filter((c) => !(hideClosed && c.status === "closed") && ok(c.haystack)); }, [cases, q, hideClosed]);
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 md:flex-row">
      <label className="relative block min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, channel, mobile, email, messages. Words can be regex, e.g. kyc|esign" aria-label="Search cases"
          className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm outline-none focus:border-brand-600" />
      </label>
      <button type="button" onClick={toggleClosed} aria-pressed={hideClosed} disabled={closed === 0 && !hideClosed}
        className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink-2 transition-colors hover:bg-sunken disabled:opacity-50">
        {hideClosed ? <Eye className="size-4" /> : <EyeOff className="size-4" />}{hideClosed ? `Show closed (${closed})` : "Hide closed"}
      </button>
      </div>
      {(q || hideClosed) && <p className="text-xs text-ink-3">{shown.length} of {cases.length} cases{hideClosed ? " · closed hidden" : ""}</p>}
      <ul className="space-y-3">
        {shown.length === 0 && <li className="text-sm text-ink-3">{cases.length ? "No case matches that search." : "No cases yet. Press Track case and paste a Slack thread link."}</li>}
        {shown.map((c) => (
          <li key={c.id} className={cn("relative rounded-2xl border bg-surface p-4 transition-colors hover:bg-canvas", c.needsAction ? "border-late" : "border-line", c.status === "closed" && "opacity-75")}>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/cases/${c.id}`} className="min-w-0 flex-1 truncate text-[15px] font-semibold after:absolute after:inset-0 after:content-['']">{c.title}</Link>
              {c.needsAction && <span className={cn(chip, "inline-flex items-center gap-1 bg-late-bg text-late")}><AlertTriangle className="size-3" />Action needed</span>}
              <span className={cn(chip, PRIORITY_CLASS[c.priority])}>{PRIORITIES.find((p) => p.id === c.priority)?.label}</span>
              <span className={cn(chip, c.status === "open" ? "bg-brand-50 text-brand-700" : "bg-sunken text-ink-3")}>{c.status === "open" ? "Open" : "Closed"}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3">
              <span className="inline-flex items-center gap-1"><Timer className="size-3.5" />{c.status === "open" ? "Pending" : "Took"} {c.pendingFor}</span>
              <span className="inline-flex items-center gap-1"><Hash className="size-3.5" />{c.threads.map((t) => t.channelName ?? t.channelId).join(", ")}</span>
              {c.mobile && <span className="inline-flex items-center gap-1"><Phone className="size-3.5" />{c.mobile}</span>}
              {c.email && <span className="inline-flex items-center gap-1"><Mail className="size-3.5" />{c.email}</span>}
              <span>{c.messages} messages{c.lastAt ? ` · last ${fmtWhen(c.lastAt)}` : ""}</span>
            </div>
            {c.pending.length > 0 && <p className="mt-2 line-clamp-2 text-[13px] text-ink-2">Pending: {c.pending.join(" · ")}</p>}
            <div className="relative z-10 mt-3 flex flex-wrap gap-2">
              {c.ticketUrl && (
                <a href={c.ticketUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-600 px-3 text-[13px] font-semibold text-on-brand hover:opacity-90"><ExternalLink className="size-4" />Open Robylon ticket</a>
              )}
              <a href={slackLink(c.threads[0])} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] font-semibold text-ink-2 hover:bg-sunken"><ArrowUpRight className="size-4" />Open Slack thread</a>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
