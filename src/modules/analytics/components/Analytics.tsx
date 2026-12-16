// The three live views: the waiting queue, chats to pull from people who are off, and open chats per agent.
import { cn } from "@/core/ui/cn";
import { Tag } from "@/core/ui/Tag";
import { Card, Empty } from "@/modules/work-distribution/components/ui";
import type { agentLoads } from "../agents";
import type { pullList } from "../pull";
import { QUEUE_ALERT_OVER, type waitingQueue } from "../queue";

const chats = (n: number) => `${n} ${n === 1 ? "chat" : "chats"}`;
const wait = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

export function Queue({ queue }: { queue: ReturnType<typeof waitingQueue> }) {
  return (
    <Card title="Waiting queue" hint={`Unassigned chats waiting for a person. Alert above ${QUEUE_ALERT_OVER}.`} className={cn(queue.alert && "border-leave bg-leave-bg")}>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1" role={queue.alert ? "alert" : "status"}>
        <span className={cn("display text-[56px] leading-none", queue.alert && "text-leave")}>{queue.waiting}{queue.partial && "+"}</span>
        <span className="text-[13px] text-ink-2">
          {queue.alert ? <b className="font-semibold text-leave">Ask agents to take chats. </b> : null}
          {queue.oldestMinutes === null ? "Nobody is waiting." : `Longest wait ${wait(queue.oldestMinutes)}.`}
        </span>
      </p>
    </Card>
  );
}

export function PullList({ list, rosterEnds }: { list: ReturnType<typeof pullList>; rosterEnds: string | null }) {
  return (
    <Card title="Chats to pull" hint="Held by someone who is off today, or not marked in the roster.">
      {list === null ? (
        <Empty>The roster has nothing for today{rosterEnds ? `; its last day is ${rosterEnds}` : ""}. Fill it in to see this list.</Empty>
      ) : !list.length ? (
        <Empty>Nobody who is off is holding a chat.</Empty>
      ) : (
        <ul className="flex flex-col">
          {list.map((a) => (
            <li key={a.id} className="flex items-center gap-3 border-b border-line py-2.5 text-sm last:border-0">
              <span className="min-w-0 flex-1 truncate font-semibold">{a.name}</span>
              <Tag kind="warn">{a.why}</Tag>
              <span className="w-20 text-right tabular-nums">{chats(a.chats)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const STATUS: Record<string, string> = { ONLINE: "Online", UNAVAILABLE: "Unavailable", OFFLINE: "Offline" };

export function Loads({ loads, others, unmatched, guessed }: ReturnType<typeof agentLoads>) {
  return (
    <Card title="Chats per agent" hint="Open chats now, fewest first. The cap is 7, or 5 for someone who joined in the last 30 days.">
      {!loads.length ? (
        <Empty>No IR matched a Robylon agent.</Empty>
      ) : (
        <ul className="grid gap-x-8 md:grid-cols-2">
          {loads.map((a) => (
            <li key={a.id} className="flex items-center gap-3 border-b border-line py-2.5 text-sm">
              <span className={cn("size-2 shrink-0 rounded-full", a.status === "ONLINE" ? "bg-brand-600" : "bg-line-strong")} aria-hidden />
              <span className="min-w-0 flex-1 truncate font-semibold">{a.name}</span>
              <span className="text-[12px] text-ink-2">{STATUS[a.status] ?? a.status}</span>
              <span className={cn("w-16 text-right tabular-nums", a.chats > a.cap && "font-semibold text-leave")}>{a.chats} of {a.cap}</span>
            </li>
          ))}
        </ul>
      )}
      {!!guessed.length && <p className="mt-4 text-[12px] leading-5 text-ink-2">Matched by first name: {guessed.map((g) => `${g.name} = ${g.robylon}`).join(", ")}.</p>}
      {!!others.length && <p className="mt-2 text-[12px] leading-5 text-ink-2">Also holding chats, not matched to an IR: {others.map((o) => `${o.name} (${o.chats})`).join(", ")}.</p>}
      {!!unmatched.length && <p className="mt-2 text-[12px] leading-5 text-ink-2">No Robylon agent with this name: {unmatched.join(", ")}. Add their Robylon spelling as an alias.</p>}
    </Card>
  );
}
