// The Analytics views: summary tiles, and tables for agents, chats open too long, chats to pull and the toggle report.
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { STATUS_LABEL, type Status } from "@/core/channels";
import { getControls } from "@/core/config";
import type { Controls } from "@/core/controls";
import { Avatar } from "@/core/ui/Avatar";
import { cn } from "cn";
import { DataTable } from "@/core/ui/DataTable";
import { Stat } from "@/core/ui/Stat";
import { Tag, type TagKind } from "@/core/ui/Tag";
import { Empty } from "@/components/ui/empty";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { nameKey, statusCounts, type AgentLoad, type agentLoads, type Held } from "../agents";
import { CUSTOMER_RESPONDED, type EmailAgentLoad, type EmailQueueTicket, type emailLoads } from "../emails";
import { readOverdueChats } from "../live";
import { byUrgency } from "../overdue";
import type { pullList } from "../pull";
import type { waitingQueue } from "../queue";
import { hmm, verdict, type ToggleRow } from "../toggle";

const TAKEN_HINT = "Chats handed over from the bot today that are with this agent, open or closed";

const chatUrl = (id: number) => `https://app.robylon.ai/unified-inbox/share/${id}`;

/** A chat number that opens the chat in Robylon, in a new tab. */
const ChatLink = ({ id }: { id: number }) => (
  <a href={chatUrl(id)} target="_blank" rel="noopener noreferrer" title="Open in Robylon"
    className="rounded tabular-nums text-brand-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-brand-600">#{id}</a>
);

const wait = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

const STATUS: Record<string, { label: string; kind: TagKind; dot: string }> = {
  ONLINE: { label: "Online", kind: "half", dot: "bg-brand-600" },
  UNAVAILABLE: { label: "Unavailable", kind: "extra", dot: "bg-extra" },
  BREAK: { label: "Break", kind: "shift", dot: "bg-shift" },
  OFFLINE: { label: "Offline", kind: "neutral", dot: "bg-line-strong" },
};
const statusOf = (s: string) => STATUS[s] ?? { label: s, kind: "neutral" as const, dot: "bg-line-strong" };

/** Photo links by name (see nameKey). */
type Photos = Map<string, string>;

const Person = ({ name, photos, dot }: { name: string; photos: Photos; dot?: string }) => (
  <span className="flex items-center gap-2.5">
    <span className="relative">
      <Avatar name={name} src={photos.get(nameKey(name))} />
      {dot && <span className={cn("absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-surface", dot)} aria-hidden />}
    </span>
    <span className="whitespace-nowrap font-semibold">{name}</span>
  </span>
);

/** A time or a count with a thin bar showing how far it is towards `of`. */
const Meter = ({ value, of, text, over }: { value: number; of: number; text: React.ReactNode; over?: boolean }) => (
  <span className="inline-flex items-center gap-2.5">
    <span className="h-1.5 w-16 overflow-hidden rounded-full bg-sunken" aria-hidden>
      <span className={cn("block h-full rounded-full", over ? "bg-leave" : "bg-brand-500")} style={{ width: `${Math.min(100, (value / of) * 100)}%` }} />
    </span>
    <span className={cn("whitespace-nowrap tabular-nums", over && "font-semibold text-leave")}>{text}</span>
  </span>
);

export function Summary({ c, queue, loads, others, pull }: { c: Controls; queue: ReturnType<typeof waitingQueue>; pull: ReturnType<typeof pullList> } & Pick<ReturnType<typeof agentLoads>, "loads" | "others">) {
  const count = (s: string) => loads.filter((a) => a.status === s).length;
  const held = loads.reduce((n, a) => n + a.chats, 0);
  const capacity = loads.reduce((n, a) => (a.status === "OFFLINE" ? n : n + a.cap), 0);
  const elsewhere = others.reduce((n, o) => n + o.chats, 0);
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Stat label="Waiting queue" alert={queue.alert} value={queue.waiting}
        note={queue.alert ? <b className="font-semibold text-leave">Above {c.QUEUE_ALERT_OVER}: ask agents to take chats.</b>
          : queue.oldestMinutes === null ? "Nobody is waiting." : `Oldest one wrote in ${wait(queue.oldestMinutes)} ago.`} />
      <Stat label="Chats with IRs" value={held} note={`Room for ${capacity} across IRs not offline.${elsewhere ? ` ${elsewhere} more with others.` : ""}`} />
      <Stat label="IRs online" value={count("ONLINE")} note={`${count("UNAVAILABLE")} unavailable · ${count("BREAK")} break · ${count("OFFLINE")} offline`} />
      <Stat label="Chats to pull" value={pull ? pull.reduce((n, a) => n + a.chats, 0) : "–"}
        note={pull ? `Held by ${pull.length} off or unmarked today.` : "Today's roster is not filled in."} />
    </div>
  );
}

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="rounded-lg border border-line px-3.5 py-2.5">
    <dt className="text-[11px] font-semibold text-ink-3">{label}</dt>
    <dd className="mt-0.5 text-[15px] font-semibold tabular-nums">{children}</dd>
  </div>
);

/** What opens when an agent's row is clicked: today's numbers and the chats they hold, waiting ones first. */
function AgentDetail({ c: limits, a, t, n, chats, emailCount, roster, now }: {
  c: Controls; a: AgentLoad; t?: ToggleRow; n: { open: number; waiting: number } | null; chats: Held[] | null; emailCount: number; roster?: Status; now: Date;
}) {
  const s = statusOf(a.status), v = t && verdict(t, limits.TOGGLE_HOURS * 60);
  const quiet = (c: Held) => (c.last_activity_at ? Math.max(0, Math.floor((now.getTime() - Date.parse(c.last_activity_at)) / 60_000)) : 0);
  const waiting = (c: Held) => c.resolution_status === "WAITING_ON_AGENT";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Tag kind={s.kind}>{s.label}</Tag>
        <span className="text-[12px] text-ink-2">Roster today: {roster ? STATUS_LABEL[roster] : "Not marked"}</span>
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <Fact label="Chats">{a.chats} of {a.cap}</Fact>
        <Fact label="Emails">{emailCount}</Fact>
        <Fact label="Open">{n?.open ?? "–"}</Fact>
        <Fact label="Waiting on agent">{n?.waiting ?? "–"}</Fact>
        <Fact label="Chats taken today">{t?.chatsTaken ?? "–"}</Fact>
        <Fact label="Toggle on">{t ? hmm(t.onMinutes) : "–"}</Fact>
        <Fact label="Break and calls">{t ? hmm(t.awayMinutes) : "–"}</Fact>
        <Fact label={`Against ${limits.TOGGLE_HOURS} h`}>{v?.text ?? "–"}</Fact>
      </dl>
      <section>
        <h3 className="mb-1 text-[12px] font-semibold text-ink-2">Chats held now</h3>
        {chats === null ? (
          <p className="text-[13px] text-ink-2">Could not read the chats from Robylon.</p>
        ) : !chats.length ? (
          <p className="text-[13px] text-ink-2">No chats.</p>
        ) : (
          <ul>
            {[...chats].sort((x, y) => Number(waiting(y)) - Number(waiting(x)) || quiet(y) - quiet(x)).map((c) => (
              <li key={c.short_id} className="border-b border-line py-2.5 text-[13px] last:border-0">
                <span className="flex items-center gap-2">
                  {c.short_id !== undefined && <ChatLink id={c.short_id} />}
                  <Tag kind={waiting(c) ? "warn" : "neutral"}>{waiting(c) ? "Waiting on agent" : "Open"}</Tag>
                  <span className="ml-auto whitespace-nowrap tabular-nums text-ink-3">quiet {wait(quiet(c))}</span>
                </span>
                {c.summary && <span className="mt-1 block text-ink-2">{c.summary}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function Agents({ c, loads, others, unmatched, guessed, today, held, emailCounts, now, roster, photos }: ReturnType<typeof agentLoads> & {
  c: Controls;
  today: ToggleRow[]; held: Held[] | null; emailCounts?: Map<string, number>; now: Date; roster: Map<number, Status>; photos: Photos;
}) {
  const times = new Map(today.map((r) => [r.personId, r]));
  const counts = held && statusCounts(held);
  return (
    <div className="flex flex-col gap-2">
      <DataTable noun="agents" empty="No IR matched a Robylon agent." sortBy={{ column: 2, desc: false }}
        filters={["Online", "Unavailable", "Break", "Offline"]}
        columns={[
          { label: "Agent" }, { label: "Status" },
          { label: "Chats", hint: `Chats held now against the cap: ${c.CHAT_CAP}${c.NEW_IR_DAYS ? `, or ${c.NEW_IR_CAP} for someone who joined in the last ${c.NEW_IR_DAYS} days` : ""}. Emails do not count towards it` },
          { label: "Open", hint: "Of those chats, the ones with status Open", right: true },
          { label: "Waiting on agent", hint: "Of those chats, the ones with status Waiting on agent", right: true },
          { label: "Chats taken", hint: TAKEN_HINT, right: true },
        ]}
        rows={loads.map((a) => {
          const s = statusOf(a.status), t = times.get(a.id);
          const n = counts && (counts.get(nameKey(a.robylon)) ?? { open: 0, waiting: 0 });
          const emails = Math.max(a.emails, emailCounts?.get(nameKey(a.robylon)) ?? 0);
          return {
            id: a.id, search: a.name, filter: s.label,
            title: <span className="flex items-center gap-3"><Avatar name={a.name} src={photos.get(nameKey(a.name))} size={40} />{a.name}</span>,
            detail: <AgentDetail c={c} a={a} t={t} n={n} chats={held && held.filter((h) => nameKey(h.assigned_human_agent ?? "") === nameKey(a.robylon))} emailCount={emails} roster={roster.get(a.id)} now={now} />,
            cells: [
              { sort: a.name, view: <Person name={a.name} photos={photos} dot={s.dot} /> },
              { sort: s.label, view: <Tag kind={s.kind}>{s.label}</Tag> },
              { sort: a.chats, view: (
                <span className="inline-flex items-center gap-2">
                  <Meter value={a.chats} of={a.cap} over={a.chats > a.cap} text={`${a.chats} of ${a.cap}`} />
                  {emails > 0 && <span className="whitespace-nowrap text-ink-3">+{emails} {emails === 1 ? "email" : "emails"}</span>}
                </span>
              ) },
              { sort: n?.open ?? -1, view: n?.open ?? "–" },
              { sort: n?.waiting ?? -1, view: n?.waiting ? <Tag kind="warn">{n.waiting}</Tag> : (n?.waiting ?? "–") },
              { sort: t?.chatsTaken ?? 0, view: t?.chatsTaken ?? 0 },
            ],
          };
        })} />
      {!!(guessed.length || others.length || unmatched.length) && (
        <Collapsible className="text-[12px] leading-5 text-ink-2">
          <CollapsibleTrigger asChild><Button type="button" variant="quiet" size="sm" className="group -ml-3">How names were matched{unmatched.length ? ` · ${unmatched.length} not found` : ""}<ChevronDown className="transition-transform group-data-[state=open]:rotate-180" /></Button></CollapsibleTrigger><CollapsibleContent className="px-1">
          {!!guessed.length && <p className="mt-1">Matched by first name: {guessed.map((g) => `${g.name} = ${g.robylon}`).join(", ")}.</p>}
          {!!others.length && <p className="mt-1">Also holding chats, not matched to an IR: {others.map((o) => `${o.name} (${o.chats})`).join(", ")}.</p>}
          {!!unmatched.length && <p className="mt-1">No Robylon agent with this name: {unmatched.join(", ")}. Add their Robylon spelling as an alias.</p>}
        </CollapsibleContent></Collapsible>
      )}
    </div>
  );
}

export function PullList({ list, rosterEnds, photos }: { list: ReturnType<typeof pullList>; rosterEnds: string | null; photos: Photos }) {
  if (list === null) return <Empty>The roster has nothing for today{rosterEnds ? `; its last day is ${rosterEnds}` : ""}. Fill it in to see this list.</Empty>;
  return (
    <DataTable noun="agents" empty="Nobody who is off is holding a chat."
      columns={[{ label: "Agent" }, { label: "Roster today" }, { label: "Chats held", right: true }]}
      rows={list.map((a) => ({
        id: a.id, search: a.name,
        cells: [{ sort: a.name, view: <Person name={a.name} photos={photos} /> }, { sort: a.why, view: <Tag kind="warn">{a.why}</Tag> }, { sort: a.chats, view: a.chats }],
      }))} />
  );
}

const FROM = { customer: ["warn", "Customer waiting"], us: ["neutral", "We replied last"], unknown: ["neutral", "Not checked"] } as const;

export async function OverdueChats({ photos }: { photos: Photos }) {
  const result = await readOverdueChats().catch((e: unknown) => (e instanceof Error ? e.message : "Could not read Robylon."));
  if (typeof result === "string") return <Empty>{result}</Empty>;
  const { OVERDUE_MINUTES } = await getControls();
  return (
    <div className="flex flex-col gap-2">
      <DataTable noun="chats" empty="No chat has been quiet that long." filters={["Customer waiting", "We replied last"]}
        columns={[
          { label: "Chat", hint: "Opens the chat in Robylon" }, { label: "Agent" },
          { label: "Last message", hint: "Where we replied last, follow up or close" },
          { label: "Quiet for", hint: `${OVERDUE_MINUTES} minutes or more. Chats on Hold or a dependency are left out`, right: true },
        ]}
        rows={[...result.chats].sort(byUrgency).map((c) => {
          const [kind, label] = FROM[c.from ?? "unknown"];
          return {
            id: c.shortId, search: `${c.shortId} ${c.agent}`, filter: label, href: chatUrl(c.shortId),
            cells: [
              { sort: c.shortId, view: <ChatLink id={c.shortId} /> },
              { sort: c.agent, view: <Person name={c.agent} photos={photos} /> },
              { sort: label, view: <Tag kind={kind}>{label}</Tag> },
              { sort: c.minutes, view: wait(c.minutes) },
            ],
          };
        })} />
      {result.partial && <p className="text-[12px] text-ink-2">Only the {result.chats.length} quietest are shown; there are more.</p>}
    </div>
  );
}

const TONE: Record<"ok" | "short" | "none", TagKind> = { ok: "half", short: "leave", none: "neutral" };

export function ToggleReport({ c, rows, days, day, today, note, photos }: { c: Controls; rows: ToggleRow[]; days: string[] | null; day: string; today: string; note: string; photos: Photos }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] leading-5 text-ink-2">Toggle on is Robylon&apos;s available time; break and calls is the rest of the logged-in time. {note}</p>
      {days === null ? (
        <Alert role="status" variant="warning">History is not being saved: the database change for it has not been applied.</Alert>
      ) : (
        <nav aria-label="Saved days" className="flex flex-wrap gap-1.5 text-[12px] font-semibold">
          {[today, ...days.filter((d) => d !== today)].map((d) => (
            <Button key={d} asChild size="sm" variant="outline" className={d === day ? "bg-fill shadow-none hover:bg-fill" : undefined}><Link href={d === today ? "/analytics" : `/analytics?day=${d}`} scroll={false} aria-current={d === day ? "page" : undefined}>{d === today ? "Today" : d.slice(5)}</Link></Button>
          ))}
        </nav>
      )}
      <DataTable key={day} noun="agents" empty="Nothing to show for this day." filters={["Short", "Met", "Not judged"]}
        columns={[
          { label: "Agent" }, { label: "Toggle on", hint: `Against ${c.TOGGLE_HOURS} hours` }, { label: "Break and calls", right: true },
          { label: "Chats taken", hint: TAKEN_HINT, right: true }, { label: `Against ${c.TOGGLE_HOURS} h` },
        ]}
        rows={rows.map((r) => {
          const v = verdict(r, c.TOGGLE_HOURS * 60);
          return {
            id: r.personId, search: r.name, filter: v.tone === "ok" ? "Met" : v.tone === "short" ? "Short" : "Not judged",
            cells: [
              { sort: r.name, view: <Person name={r.name} photos={photos} /> },
              { sort: r.onMinutes, view: <Meter value={r.onMinutes} of={c.TOGGLE_HOURS * 60} text={hmm(r.onMinutes)} /> },
              { sort: r.awayMinutes, view: hmm(r.awayMinutes) },
              { sort: r.chatsTaken, view: r.chatsTaken },
              { sort: v.text, view: <Tag kind={TONE[v.tone]}>{v.text}</Tag> },
            ],
          };
        })} />
    </div>
  );
}

const EMAIL_STATUS: Record<string, { kind: TagKind; label: string }> = {
  [CUSTOMER_RESPONDED]: { kind: "extra", label: "Customer responded" },
  WAITING_ON_AGENT: { kind: "leave", label: "Waiting on agent" },
  OPEN: { kind: "edited", label: "Open" },
};
const emailStatusOf = (status: string) => EMAIL_STATUS[status] ?? { kind: "neutral" as const, label: status };

export function EmailSummary({ c, summary }: { c: Controls; summary: ReturnType<typeof emailLoads>["summary"] }) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Stat label="Agents w/ inbox" value={summary.agentsWithInbox}
        note={`${summary.totalAssignedInbox} active ${summary.totalAssignedInbox === 1 ? "email" : "emails"} assigned right now.`} />
      <Stat label="Unassigned open" alert={summary.unassignedOpen > c.EMAIL_QUEUE_OVER} value={summary.unassignedOpen}
        note={summary.unassignedOpen ? "OPEN emails (last 7 days) waiting in the queue." : "No unassigned OPEN emails."} />
      <Stat label="Customer responded" value={summary.customerResponded}
        note={`${summary.customerRespondedUnassigned} unassigned · active replies waiting.`} />
      <Stat label="Waiting on agent" value={summary.waitingOnAgent}
        note={`${summary.openTooLongCount} open over ${c.EMAIL_OVERDUE_HOURS} h.`} />
    </div>
  );
}

function EmailAgentDetail({ a, roster, now }: { a: EmailAgentLoad; roster?: Status; now: Date }) {
  const s = statusOf(a.status);
  const age = (c: EmailAgentLoad["held"][number]) => {
    const t = Date.parse(c.first_customer_message_at || c.created_at);
    return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / 60_000)) : 0;
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Tag kind={s.kind}>{s.label}</Tag>
        <span className="text-[12px] text-ink-2">Roster today: {roster ? STATUS_LABEL[roster] : "Not marked"}</span>
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <Fact label="In inbox">{a.inInbox}</Fact>
        <Fact label="Taken today">{a.takenToday}</Fact>
        <Fact label="Closed today">{a.closedToday}</Fact>
      </dl>
      <section>
        <h3 className="mb-1 text-[12px] font-semibold text-ink-2">Inbox emails now</h3>
        {!a.held.length ? (
          <p className="text-[13px] text-ink-2">No active inbox emails.</p>
        ) : (
          <ul>
            {[...a.held].sort((x, y) => age(y) - age(x)).map((c) => {
              const st = emailStatusOf(c.resolution_status);
              const subj = (c.extra?.subject || c.preview || "").trim();
              return (
                <li key={c.ticket_id} className="border-b border-line py-2.5 text-[13px] last:border-0">
                  <span className="flex items-center gap-2">
                    <ChatLink id={c.short_id} />
                    <Tag kind={st.kind}>{st.label}</Tag>
                    <span className="ml-auto whitespace-nowrap tabular-nums text-ink-3">{wait(age(c))}</span>
                  </span>
                  {subj && <span className="mt-1 block text-ink-2">{subj}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

export function EmailAgents({ c, loads, unmatched, guessed, now, roster, photos }: Pick<ReturnType<typeof emailLoads>, "loads" | "unmatched" | "guessed"> & {
  c: Controls;
  now: Date; roster: Map<number, Status>; photos: Photos;
}) {
  const maxInbox = Math.max(1, ...loads.map((l) => l.inInbox));
  return (
    <div className="flex flex-col gap-2">
      <DataTable noun="agents" empty="No agents found." sortBy={null}
        filters={["Has Inbox", "Online", "Unavailable", "Break", "Offline"]}
        columns={[
          { label: "Agent" },
          { label: "Status" },
          { label: "In inbox", hint: "Assigned OPEN, Customer responded, and Waiting on agent emails. Agents with active inbox emails are pinned to the top" },
          { label: "Taken today", hint: "Emails newly assigned to this agent today in IST (from Robylon daily rollup)", right: true },
          { label: "Closed today", hint: "Emails closed today in IST while assigned to this agent", right: true },
        ]}
        rows={loads.map((a) => {
          const s = statusOf(a.status);
          return {
            id: a.key,
            search: `${a.name} ${a.robylon}`,
            filter: a.inInbox > 0 ? ["Has Inbox", s.label] : s.label,
            title: <span className="flex items-center gap-3"><Avatar name={a.name} src={photos.get(nameKey(a.name))} size={40} />{a.name}</span>,
            detail: <EmailAgentDetail a={a} roster={a.personId ? roster.get(a.personId) : undefined} now={now} />,
            cells: [
              { sort: a.name, view: <Person name={a.name} photos={photos} dot={s.dot} /> },
              { sort: s.label, view: <Tag kind={s.kind}>{s.label}</Tag> },
              {
                sort: a.inInbox,
                view: <Meter value={a.inInbox} of={maxInbox} over={a.inInbox >= c.EMAIL_INBOX_FULL} text={a.inInbox} />,
              },
              { sort: a.takenToday, view: a.takenToday },
              { sort: a.closedToday, view: a.closedToday },
            ],
          };
        })} />
      {!!(guessed.length || unmatched.length) && (
        <Collapsible className="text-[12px] leading-5 text-ink-2">
          <CollapsibleTrigger asChild><Button type="button" variant="quiet" size="sm" className="group -ml-3">How names were matched{unmatched.length ? ` · ${unmatched.length} not found` : ""}<ChevronDown className="transition-transform group-data-[state=open]:rotate-180" /></Button></CollapsibleTrigger><CollapsibleContent className="px-1">
          {!!guessed.length && <p className="mt-1">Matched by first name: {guessed.map((g) => `${g.name} = ${g.robylon}`).join(", ")}.</p>}
          {!!unmatched.length && <p className="mt-1">No Robylon agent with this name: {unmatched.join(", ")}. Add their Robylon spelling as an alias.</p>}
        </CollapsibleContent></Collapsible>
      )}
    </div>
  );
}

export function EmailOverdue({ c, items, photos }: { c: Controls; items: EmailQueueTicket[]; photos: Photos }) {
  return (
    <DataTable noun="emails" empty={`No email has been open over ${c.EMAIL_OVERDUE_HOURS} hours.`}
      filters={["Customer responded", "Waiting on agent", "Open"]}
      columns={[
        { label: "Email", hint: "Opens the ticket in Robylon" },
        { label: "Subject" },
        { label: "Agent" },
        { label: "Status" },
        { label: "Open for", hint: `${c.EMAIL_OVERDUE_HOURS} hours or more since the customer wrote in`, right: true },
      ]}
      rows={items.map((t) => {
        const st = emailStatusOf(t.status);
        return {
          id: t.ticketId,
          search: `${t.shortId} ${t.subject} ${t.requesterName} ${t.assignee ?? ""}`,
          filter: st.label,
          href: chatUrl(t.shortId),
          cells: [
            { sort: t.shortId, view: <ChatLink id={t.shortId} /> },
            { sort: t.subject, view: <span className="block max-w-[340px] truncate" title={t.subject}>{t.subject}</span> },
            { sort: t.assignee ?? "Unassigned", view: t.assignee ? <Person name={t.assignee} photos={photos} /> : <span className="text-ink-3">Unassigned</span> },
            { sort: st.label, view: <Tag kind={st.kind}>{st.label}</Tag> },
            { sort: t.minutes, view: wait(t.minutes) },
          ],
        };
      })} />
  );
}

export function EmailPullList({ items }: { items: EmailQueueTicket[] }) {
  return (
    <DataTable noun="emails" empty="No unassigned inbox emails to pull."
      filters={["Customer responded", "Waiting on agent", "Open"]}
      columns={[
        { label: "Email", hint: "Opens the ticket in Robylon" },
        { label: "Subject" },
        { label: "Customer" },
        { label: "Status" },
        { label: "Waiting", hint: "Time since the customer first wrote in", right: true },
      ]}
      rows={items.map((t) => {
        const st = emailStatusOf(t.status);
        return {
          id: t.ticketId,
          search: `${t.shortId} ${t.subject} ${t.requesterName}`,
          filter: st.label,
          href: chatUrl(t.shortId),
          cells: [
            { sort: t.shortId, view: <ChatLink id={t.shortId} /> },
            { sort: t.subject, view: <span className="block max-w-[340px] truncate" title={t.subject}>{t.subject}</span> },
            { sort: t.requesterName, view: <span className="text-ink-2">{t.requesterName}</span> },
            { sort: st.label, view: <Tag kind={st.kind}>{st.label}</Tag> },
            { sort: t.minutes, view: wait(t.minutes) },
          ],
        };
      })} />
  );
}
