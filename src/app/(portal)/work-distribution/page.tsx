// Route /work-distribution: pick a task and a time frame, see who is trained on it and who is not getting their share.
import { dayParts, shortDate, todayIST } from "@/core/dates";
import { requireSession } from "@/core/auth";
import { TRAINED_TASKS } from "@/modules/people/types";
import { getAgentDays } from "@/modules/work-distribution/queries";
import { resolveRange } from "@/modules/work-distribution/range";
import { Controls, type View } from "@/modules/work-distribution/components/Controls";
import { Overview, TaskView } from "@/modules/work-distribution/components/WorkDistribution";

export const dynamic = "force-dynamic";

export default async function WorkDistributionPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await requireSession();
  const today = todayIST();
  const { key, from, to } = resolveRange(sp, today);
  const view: View = (TRAINED_TASKS as readonly string[]).includes(sp.task ?? "") ? (sp.task as View) : "all";
  const agents = await getAgentDays(from, to);
  const qs = new URLSearchParams({ range: key, ...(key === "custom" ? { from, to } : {}) }).toString();
  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="pb-5 pt-4 md:pt-5">
        <h1 className="display text-[48px] md:text-[44px]">Work distribution</h1>
        <p className="mt-1 text-[13px] text-ink-2">Is every trained associate getting a fair turn on each task?</p>
      </header>
      <Controls view={view} range={key} from={from} to={to} today={today}
        span={`${shortDate(from)}${dayParts(from).year === dayParts(to).year ? "" : ` ${dayParts(from).year}`} to ${shortDate(to)} ${dayParts(to).year}`} />
      {view === "all" ? <Overview agents={agents} qs={qs} /> : <TaskView agents={agents} task={view} />}
    </div>
  );
}
