// Route /analytics: live chat numbers from Robylon (waiting queue, chats to pull, chats per agent).
import { requireSession } from "@/core/auth";
import { todayIST } from "@/core/dates";
import { agentLoads } from "@/modules/analytics/agents";
import { Loads, PullList, Queue } from "@/modules/analytics/components/Analytics";
import { Refresh } from "@/modules/analytics/components/Refresh";
import { readRobylonLive } from "@/modules/analytics/live";
import { pullList } from "@/modules/analytics/pull";
import { getIrs, getRosterStatuses } from "@/modules/analytics/queries";
import { waitingQueue } from "@/modules/analytics/queue";
import { Empty } from "@/modules/work-distribution/components/ui";

export const dynamic = "force-dynamic";

const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

export default async function AnalyticsPage() {
  await requireSession();
  const today = todayIST();
  const [live, irs, roster] = await Promise.all([
    readRobylonLive().catch((e: unknown) => (e instanceof Error ? e.message : "Could not read Robylon.")),
    getIrs(),
    getRosterStatuses(today),
  ]);
  const agents = typeof live === "string" ? null : agentLoads(live.rows, irs, today);
  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3 pb-5 pt-4 md:pt-5">
        <h1 className="display text-[48px] md:text-[44px]">Analytics</h1>
        <div className="flex items-center gap-3">
          {typeof live !== "string" && <span className="text-[12px] text-ink-2">Read from Robylon at {clock.format(live.readAt)}</span>}
          <Refresh />
        </div>
      </header>
      {typeof live === "string" || !agents ? (
        <Empty>{String(live)}</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Queue queue={waitingQueue(live.queue)} />
            <PullList list={pullList(agents.loads, roster.statuses)} rosterEnds={roster.lastDay} />
          </div>
          <Loads {...agents} />
        </div>
      )}
    </div>
  );
}
