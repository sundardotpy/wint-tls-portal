// The Analytics views: summary tiles, and tables for agents, chats open too long, chats to pull and the toggle report.
import Link from "next/link";
import { Avatar } from "@/core/ui/Avatar";
import { cn } from "@/core/ui/cn";
import { DataTable } from "@/core/ui/DataTable";
import { Tag, type TagKind } from "@/core/ui/Tag";
import { Empty } from "@/modules/work-distribution/components/ui";
import { nameKey, statusCounts, type agentLoads, type Held } from "../agents";
import { readOverdueChats } from "../live";
import { byUrgency, OVERDUE_MINUTES } from "../overdue";
import type { pullList } from "../pull";
import { QUEUE_ALERT_OVER, type waitingQueue } from "../queue";
import { hmm, REQUIRED_MINUTES, verdict, type ToggleRow } from "../toggle";

const TAKEN_HINT = "Chats handed over from the bot today that are with this agent, open or closed";

const wait = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

const STATUS: Record<string, { label: string; kind: TagKind; dot: string }> = {
  ONLINE: { label: "Online", kind: "half", dot: "bg-brand-600" },
  UNAVAILABLE: { label: "Unavailable", kind: "extra", dot: "bg-extra" },
  OFFLINE: { label: "Offline", kind: "neutral", dot: "bg-line-strong" },
};
const statusOf = (s: string) => STATUS[s] ?? { label: s, kind: "neutral" as const, dot: "bg-line-strong" };

const Person = ({ name, dot }: { name: string; dot?: string }) => (
  <span className="flex items-center gap-2.5">
    <span className="relative">
      <Avatar name={name} />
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

function Tile({ label, value, note, alert }: { label: string; value: React.ReactNode; note: React.ReactNode; alert?: boolean }) {
  return (
    <div className={cn("rounded-[18px] border border-line bg-surface p-4", alert && "border-leave bg-leave-bg")} role={alert ? "alert" : undefined}>
      <p className="text-[12px] font-semibold text-ink-2">{label}</p>
      <p className={cn("display mt-2 text-[40px]", alert && "text-leave")}>{value}</p>
      <p className="mt-1 text-[12px] leading-5 text-ink-2">{note}</p>
    </div>
  );
}

export function Summary({ queue, loads, others, pull }: { queue: ReturnType<typeof waitingQueue>; pull: ReturnType<typeof pullList> } & Pick<ReturnType<typeof agentLoads>, "loads" | "others">) {
  const count = (s: string) => loads.filter((a) => a.status === s).length;
  const held = loads.reduce((n, a) => n + a.chats, 0);
  const capacity = loads.reduce((n, a) => (a.status === "OFFLINE" ? n : n + a.cap), 0);
  const elsewhere = others.reduce((n, o) => n + o.chats, 0);
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Tile label="Waiting queue" alert={queue.alert} value={queue.waiting}
        note={queue.alert ? <b className="font-semibold text-leave">Above {QUEUE_ALERT_OVER}: ask agents to take chats.</b>
          : queue.oldestMinutes === null ? "Nobody is waiting." : `Oldest one wrote in ${wait(queue.oldestMinutes)} ago.`} />
      <Tile label="Chats with IRs" value={held} note={`Room for ${capacity} across IRs not offline.${elsewhere ? ` ${elsewhere} more with others.` : ""}`} />
      <Tile label="IRs online" value={count("ONLINE")} note={`${count("UNAVAILABLE")} unavailable · ${count("OFFLINE")} offline`} />
      <Tile label="Chats to pull" value={pull ? pull.reduce((n, a) => n + a.chats, 0) : "–"}
        note={pull ? `Held by ${pull.length} off or unmarked today.` : "Today's roster is not filled in."} />
    </div>
  );
}

export function Agents({ loads, others, unmatched, guessed, today, held }: ReturnType<typeof agentLoads> & { today: ToggleRow[]; held: Held[] | null }) {
  const times = new Map(today.map((r) => [r.personId, r]));
  const counts = held && statusCounts(held);
  return (
    <div className="flex flex-col gap-2">
      <DataTable noun="agents" empty="No IR matched a Robylon agent." sortBy={{ column: 2, desc: false }}
        filters={["Online", "Unavailable", "Offline"]}
        columns={[
          { label: "Agent" }, { label: "Status" },
          { label: "Chats", hint: "Chats held now against the cap: 7, or 5 for someone who joined in the last 30 days. Emails do not count towards it" },
          { label: "Open", hint: "Of those chats, the ones with status Open", right: true },
          { label: "Waiting on agent", hint: "Of those chats, the ones with status Waiting on agent", right: true },
          { label: "Chats taken", hint: TAKEN_HINT, right: true },
        ]}
        rows={loads.map((a) => {
          const s = statusOf(a.status), t = times.get(a.id);
          const n = counts && (counts.get(nameKey(a.robylon)) ?? { open: 0, waiting: 0 });
          return {
            id: a.id, search: a.name, filter: s.label,
            cells: [
              { sort: a.name, view: <Person name={a.name} dot={s.dot} /> },
              { sort: s.label, view: <Tag kind={s.kind}>{s.label}</Tag> },
              { sort: a.chats, view: (
                <span className="inline-flex items-center gap-2">
                  <Meter value={a.chats} of={a.cap} over={a.chats > a.cap} text={`${a.chats} of ${a.cap}`} />
                  {a.emails > 0 && <span className="whitespace-nowrap text-ink-3">+{a.emails} {a.emails === 1 ? "email" : "emails"}</span>}
                </span>
              ) },
              { sort: n?.open ?? -1, view: n?.open ?? "–" },
              { sort: n?.waiting ?? -1, view: n?.waiting ? <Tag kind="warn">{n.waiting}</Tag> : (n?.waiting ?? "–") },
              { sort: t?.chatsTaken ?? 0, view: t?.chatsTaken ?? 0 },
            ],
          };
        })} />
      {!!(guessed.length || others.length || unmatched.length) && (
        <details className="text-[12px] leading-5 text-ink-2">
          <summary className="cursor-pointer font-semibold">How names were matched{unmatched.length ? ` · ${unmatched.length} not found` : ""}</summary>
          {!!guessed.length && <p className="mt-1">Matched by first name: {guessed.map((g) => `${g.name} = ${g.robylon}`).join(", ")}.</p>}
          {!!others.length && <p className="mt-1">Also holding chats, not matched to an IR: {others.map((o) => `${o.name} (${o.chats})`).join(", ")}.</p>}
          {!!unmatched.length && <p className="mt-1">No Robylon agent with this name: {unmatched.join(", ")}. Add their Robylon spelling as an alias.</p>}
        </details>
      )}
    </div>
  );
}

export function PullList({ list, rosterEnds }: { list: ReturnType<typeof pullList>; rosterEnds: string | null }) {
  if (list === null) return <Empty>The roster has nothing for today{rosterEnds ? `; its last day is ${rosterEnds}` : ""}. Fill it in to see this list.</Empty>;
  return (
    <DataTable noun="agents" empty="Nobody who is off is holding a chat."
      columns={[{ label: "Agent" }, { label: "Roster today" }, { label: "Chats held", right: true }]}
      rows={list.map((a) => ({
        id: a.id, search: a.name,
        cells: [{ sort: a.name, view: <Person name={a.name} /> }, { sort: a.why, view: <Tag kind="warn">{a.why}</Tag> }, { sort: a.chats, view: a.chats }],
      }))} />
  );
}

const FROM = { customer: ["warn", "Customer waiting"], us: ["neutral", "We replied last"], unknown: ["neutral", "Not checked"] } as const;

export async function OverdueChats() {
  const result = await readOverdueChats().catch((e: unknown) => (e instanceof Error ? e.message : "Could not read Robylon."));
  if (typeof result === "string") return <Empty>{result}</Empty>;
  return (
    <div className="flex flex-col gap-2">
      <DataTable noun="chats" empty="No chat has been quiet that long." filters={["Customer waiting", "We replied last"]}
        columns={[
          { label: "Chat", hint: "Search this number in the Robylon inbox" }, { label: "Agent" },
          { label: "Last message", hint: "Where we replied last, follow up or close" },
          { label: "Quiet for", hint: `${OVERDUE_MINUTES} minutes or more. Chats on Hold or a dependency are left out`, right: true },
        ]}
        rows={[...result.chats].sort(byUrgency).map((c) => {
          const [kind, label] = FROM[c.from ?? "unknown"];
          return {
            id: c.shortId, search: `${c.shortId} ${c.agent}`, filter: label,
            cells: [
              { sort: c.shortId, view: <span className="tabular-nums text-ink-2">#{c.shortId}</span> },
              { sort: c.agent, view: <Person name={c.agent} /> },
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

export function ToggleReport({ rows, days, day, today, note }: { rows: ToggleRow[]; days: string[] | null; day: string; today: string; note: string }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] leading-5 text-ink-2">Toggle on is Robylon&apos;s available time; break and calls is the rest of the logged-in time. {note}</p>
      {days === null ? (
        <p className="text-[12px] font-medium text-extra">History is not being saved: the database change for it has not been applied.</p>
      ) : (
        <nav aria-label="Saved days" className="flex flex-wrap gap-1.5 text-[12px] font-semibold">
          {[today, ...days.filter((d) => d !== today)].map((d) => (
            <Link key={d} href={d === today ? "/analytics" : `/analytics?day=${d}`} scroll={false} aria-current={d === day ? "page" : undefined}
              className={cn("rounded-full border px-3 py-1", d === day ? "border-ink bg-ink text-surface" : "border-line text-ink-2 hover:bg-sunken")}>{d === today ? "Today" : d.slice(5)}</Link>
          ))}
        </nav>
      )}
      <DataTable key={day} noun="agents" empty="Nothing to show for this day." filters={["Short", "Met", "Not judged"]}
        columns={[
          { label: "Agent" }, { label: "Toggle on", hint: "Against 7 hours" }, { label: "Break and calls", right: true },
          { label: "Chats taken", hint: TAKEN_HINT, right: true }, { label: "Against 7 h" },
        ]}
        rows={rows.map((r) => {
          const v = verdict(r);
          return {
            id: r.personId, search: r.name, filter: v.tone === "ok" ? "Met" : v.tone === "short" ? "Short" : "Not judged",
            cells: [
              { sort: r.name, view: <Person name={r.name} /> },
              { sort: r.onMinutes, view: <Meter value={r.onMinutes} of={REQUIRED_MINUTES} text={hmm(r.onMinutes)} /> },
              { sort: r.awayMinutes, view: hmm(r.awayMinutes) },
              { sort: r.chatsTaken, view: r.chatsTaken },
              { sort: v.text, view: <Tag kind={TONE[v.tone]}>{v.text}</Tag> },
            ],
          };
        })} />
    </div>
  );
}
