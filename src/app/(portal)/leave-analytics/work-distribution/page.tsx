// Route /leave-analytics/work-distribution: how evenly each task's days are spread across trained associates since 1 Sep.
import { dayParts, shortDate, todayIST } from "@/core/dates";
import { requireSession } from "@/core/auth";
import { AnalyticsPicker } from "@/modules/leave-analytics/components/AnalyticsPicker";
import { getAgentDays } from "@/modules/work-distribution/queries";
import { WorkDistribution } from "@/modules/work-distribution/components/WorkDistribution";

export const dynamic = "force-dynamic";

// ponytail: fixed start date; make it a ?from= filter if the window needs to move.
const FROM = "2026-09-01";

export default async function WorkDistributionPage() {
  await requireSession();
  const today = todayIST();
  const agents = await getAgentDays(FROM, today);
  return (
    <div className="px-5 pb-10 md:px-8">
      <div className="pt-4 md:pt-5"><AnalyticsPicker current="work" /></div>
      <header className="pb-5">
        <h1 className="display text-[48px] md:text-[44px]">Work distribution</h1>
        <p className="mt-1 text-[13px] text-ink-2">{`${shortDate(FROM)} ${dayParts(FROM).year} to ${shortDate(today)} ${dayParts(today).year} · is every trained associate getting a fair turn on each task?`}</p>
      </header>
      <WorkDistribution agents={agents} />
    </div>
  );
}
