// Balances tab: how many people are over, low or on pace to run out of leave, the table of balances, and leave by time
// on CX.
import { dayParts } from "@/core/dates";
import { Tag } from "@/core/ui/Tag";
import type { BalanceStat, BalanceStatus, TenureBand } from "../model";
import { Bar, Card, Empty, Stat, StatGroup } from "./ui";

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const STATUS: Record<BalanceStatus, { label: string; kind: "leave" | "extra" | "neutral" | "edited" }> = {
  overdrawn: { label: "Over the limit", kind: "leave" },
  on_pace_to_run_out: { label: "On pace to run out", kind: "extra" },
  low: { label: "Running low", kind: "extra" },
  healthy: { label: "Healthy", kind: "edited" },
};

export function Balances({ stats, tenure, asOf }: { stats: BalanceStat[]; tenure: TenureBand[]; asOf: string }) {
  if (!stats.length) return <Empty>No leave balances are loaded yet.</Empty>;
  const count = (s: BalanceStatus) => stats.filter((b) => b.status === s).length;
  const p = dayParts(asOf);
  const mismatches = stats.filter((s) => s.mismatch);
  return (
    <div className="flex flex-col gap-5">
      <StatGroup>
        <Stat value={count("overdrawn")} label="Over their yearly leave" tone="leave" />
        <Stat value={count("on_pace_to_run_out")} label="On pace to run out by December" />
        <Stat value={count("low")} label="Under 5 days left" />
        <Stat value={stats.length} label="People tracked" />
      </StatGroup>

      <Card title="Leave left this year" hint={`From the leave sheet's tracker, as of ${p.day} ${p.month} ${p.year}. Least left first. “Pace” is each person's average monthly leave carried to December.`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-[13px]">
            <thead className="text-[11px] font-semibold text-ink-3">
              <tr>
                <th className="pb-2 font-semibold">Person</th><th className="pb-2 font-semibold">Used of yearly leave</th>
                <th className="pb-2 text-right font-semibold">Left now</th><th className="pb-2 text-right font-semibold">By December at this pace</th><th className="pb-2 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {stats.map((b) => (
                <tr key={b.personId} className="border-t border-line">
                  <td className="py-2.5"><p className="font-semibold">{b.name}</p><p className="text-[11px] text-ink-2">{b.pod === "TLs" ? "Team lead" : b.pod}</p></td>
                  <td className="w-44 py-2.5 pr-4"><Bar pct={Math.min(100, b.usedPct)} className={b.status === "overdrawn" ? "bg-leave" : b.status === "on_pace_to_run_out" || b.status === "low" ? "bg-extra" : undefined} /><p className="mt-1 text-[11px] text-ink-2">{num(b.taken)} taken · {b.usedPct}% of {num(b.entitlement + b.carryForward)}</p></td>
                  <td className={`py-2.5 text-right text-[15px] tabular-nums ${b.available < 0 ? "font-semibold text-leave" : ""}`}>{num(b.available)}</td>
                  <td className={`py-2.5 text-right tabular-nums ${b.projectedEnd < 0 ? "text-leave" : "text-ink-2"}`}>{num(b.projectedEnd)}</td>
                  <td className="py-2.5 text-right"><Tag kind={STATUS[b.status].kind}>{STATUS[b.status].label}</Tag></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {mismatches.length > 0 && (
          <p className="mt-4 rounded-[14px] bg-extra-bg px-3.5 py-2.5 text-[12px] leading-5 text-extra">
            The sheet's own balance does not match its monthly numbers for {mismatches.map((m) => m.name).join(", ")}. The balance shown is the sheet's; worth checking the row.
          </p>
        )}
      </Card>

      {tenure.some((t) => t.workedDays > 0) && (
        <Card title="Does leave change with time on CX?" hint="Leave days for every 100 days on the roster, by how long the person had been here that day. Joining date is the start of their training batch.">
          <div className="grid gap-3 sm:grid-cols-3">
            {tenure.map((t) => (
              <div key={t.band} className="rounded-[18px] bg-sunken px-4 py-3">
                <p className="text-[28px] font-light leading-9">{t.per100}</p>
                <p className="text-[12px] font-medium">{t.band}</p>
                <p className="text-[11px] text-ink-2">{t.people} people · {num(t.leaveDays)} leave days</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
