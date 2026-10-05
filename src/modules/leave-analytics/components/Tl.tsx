import { shortDate } from "@/core/dates";
import { cn } from "@/core/ui/cn";
import { Tag, type TagKind } from "@/core/ui/Tag";
import type { BalanceView, Compliance, CoverageDay, GridCell, GridPerson, Quality, SlackStats, Snapshot, UpcomingLeave } from "../tl";
import { Bar, Card, Empty, Stat } from "./ui";

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const range = (a: string, b: string) => (a === b ? shortDate(a) : `${shortDate(a)} – ${shortDate(b)}`);
const podName = (p: string) => (p === "TLs" ? "Team leads" : p);
const th = "pb-2 text-[11px] font-semibold text-ink-3";

// ------------------------------------------------------------------ A. snapshot

export function SnapshotView({ s, scope }: { s: Snapshot; scope: string }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat value={s.headcount} label="Active people" />
        <Stat value={`${s.leaveRate}%`} label={`Leave rate · ${num(s.leaveDays)} of ${s.scheduledDays} scheduled days`} tone="leave" />
        <Stat value={s.pending} label="Requests waiting for approval" tone={s.pending ? "leave" : undefined} />
        <Stat value={`${s.sameDayRate}%`} label={`Raised on or after the day (${s.sameDay} of ${s.requests})`} />
        <Stat value={s.halfDays} label={`Half days · ${s.firstHalf} first half, ${s.secondHalf} second half`} />
        <Stat value={s.weekOffDays} label="Week-off days (not leave)" />
        <Stat value={s.extraDays} label={`Extra days on the roster · ${s.extraRequests} requests`} />
        <Stat value={s.lowBalance + s.negativeBalance} label={`Low or negative balance (${s.negativeBalance} at zero or below)`} tone={s.negativeBalance ? "leave" : undefined} />
      </div>
      {(s.sabbaticalDays > 0 || s.maternityDays > 0) && (
        <p className="rounded-[14px] bg-sunken px-4 py-3 text-[13px] text-ink-2">Away for longer, counted apart from leave: {s.sabbaticalDays} sabbatical days, {s.maternityDays} maternity days.</p>
      )}
      <Card title="Leave rate by team" hint={`${scope}. Leave days are full days plus half of each half day, over days people were scheduled. Week offs are left out.`}>
        <Table head={["Team", "People", "Leave days", "Rate", "Half days", "Week offs"]}>
          {s.byTeam.map((t) => (
            <tr key={t.pod} className="border-t border-line">
              <td className="py-2.5 font-semibold">{podName(t.pod)}</td><td className="text-right tabular-nums">{t.people}</td>
              <td className="text-right tabular-nums">{num(t.leave)}</td>
              <td className="w-40 pl-4"><div className="flex items-center gap-2"><Bar pct={t.rate * 4} className="bg-leave" /><span className="w-12 text-right tabular-nums">{t.rate}%</span></div></td>
              <td className="text-right tabular-nums">{t.halfDays}</td><td className="text-right tabular-nums text-ink-2">{t.weekOff}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Leave rate by person" hint="Highest first. People with no scheduled days in the period are not listed.">
        <Table head={["Person", "Team", "Leave days", "Rate", "Half days"]}>
          {s.byPerson.slice(0, 25).map((p) => (
            <tr key={p.name} className="border-t border-line">
              <td className="py-2.5 font-semibold">{p.name}</td><td className="text-ink-2">{podName(p.pod)}</td>
              <td className="text-right tabular-nums">{num(p.leave)}</td><td className="text-right tabular-nums">{p.rate}%</td><td className="text-right tabular-nums">{p.halfDays}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-[13px]">
        <thead><tr>{head.map((h, i) => <th key={h} className={cn(th, i > 1 && "text-right", "font-semibold")}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

// ------------------------------------------------------------------ B. calendar and coverage

const CELL: Record<string, { bg: string; ch: string; label: string }> = {
  working: { bg: "bg-sunken", ch: "", label: "Working" },
  leave: { bg: "bg-leave", ch: "L", label: "Leave" },
  half_day: { bg: "bg-half", ch: "½", label: "Half day" },
  week_off: { bg: "bg-surface border border-line", ch: "·", label: "Week off" },
  extra_day: { bg: "bg-extra", ch: "E", label: "Extra day" },
  sabbatical: { bg: "bg-sabbatical", ch: "S", label: "Sabbatical" },
  maternity: { bg: "bg-maternity", ch: "M", label: "Maternity" },
};

function Cell({ c, date }: { c?: GridCell; date: string }) {
  const k = CELL[c?.status ?? ""] ?? CELL.working;
  const half = c?.half === "first_half" ? "available 1st half" : c?.half === "second_half" ? "available 2nd half" : "";
  return <span title={`${shortDate(date)} · ${k.label}${half ? ` (${half})` : ""}`} className={cn("flex size-6 shrink-0 items-center justify-center rounded-[6px] text-[10px] font-semibold", k.bg, c?.status && c.status !== "week_off" && c.status !== "working" ? "text-on-brand" : "text-ink-3")}>{k.ch}</span>;
}

export function CalendarView({ grid, dates, coverage, ahead, upcoming, holidays, today }: {
  grid: GridPerson[]; dates: string[]; coverage: CoverageDay[]; ahead: CoverageDay[];
  upcoming: Record<7 | 14 | 30, UpcomingLeave[]>; holidays: { date: string; name: string }[]; today: string;
}) {
  const tooWide = dates.length > 35;
  const risky = ahead.filter((d) => d.flagged);
  const hol = new Map(holidays.map((h) => [h.date, h.name]));
  return (
    <div className="flex flex-col gap-5">
      <Card title="Who is away soon" hint="From the roster, merged by run of days. “Roster only” means no request was found for it.">
        <div className="grid gap-5 md:grid-cols-2">
          {([7, 14, 30] as const).map((n) => (
            <div key={n} className={n === 30 ? "md:col-span-2" : undefined}>
              <p className="mb-2 text-[12px] font-semibold text-ink-2">Next {n} days · {upcoming[n].length} {upcoming[n].length === 1 ? "entry" : "entries"}</p>
              {upcoming[n].length ? <UpcomingList items={upcoming[n]} /> : <Empty>Nobody is on leave in this window.</Empty>}
            </div>
          ))}
        </div>
      </Card>

      <Card title="Coverage risk" hint="Share of the team away each day: people on leave, half a person for each half day, and anyone on sabbatical or maternity. Week offs are shown but not counted. Flagged above 30%.">
        {risky.length ? (
          <ul className="mb-4 flex flex-wrap gap-2">
            {risky.map((d) => <li key={d.date}><Tag kind="leave">{shortDate(d.date)} · {d.riskPct}% away</Tag></li>)}
          </ul>
        ) : <p className="mb-4 text-[13px] text-ink-2">No day in the next 30 days is above 30%.</p>}
        <Table head={["Day", "On leave", "Half days", "Away long term", "Week off", "Away"]}>
          {ahead.filter((d) => d.date >= today && d.team > 0).slice(0, 30).map((d) => (
            <tr key={d.date} className={cn("border-t border-line", d.flagged && "bg-leave-bg")}>
              <td className="py-2"><span className="font-semibold">{shortDate(d.date)}</span>{d.holiday && <span className="ml-2 text-[11px] text-extra">{d.holiday}</span>}</td>
              <td className="text-right tabular-nums">{d.leave}</td><td className="text-right tabular-nums">{d.half}</td><td className="text-right tabular-nums">{d.away}</td>
              <td className="text-right tabular-nums text-ink-2">{d.weekOff}</td><td className={cn("text-right tabular-nums font-semibold", d.flagged && "text-leave")}>{d.riskPct}%</td>
            </tr>
          ))}
        </Table>
        {!ahead.some((d) => d.team > 0) && <Empty>The roster for the coming days is not loaded.</Empty>}
      </Card>

      <Card title="Team calendar" hint="One row per person, one square per day in the chosen period. Hover a square for the day.">
        {tooWide ? <Empty>The period is longer than 5 weeks. Pick a week or a month to see the person-by-day grid.</Empty> : !grid.length ? <Empty>No roster rows for these filters.</Empty> : (
          <>
            <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-ink-2">
              {Object.entries(CELL).filter(([k]) => k !== "working").map(([k, v]) => <span key={k} className="flex items-center gap-1.5"><span className={cn("size-3 rounded-[4px]", v.bg)} />{v.label}</span>)}
            </div>
            <div className="overflow-x-auto">
              <div className="inline-block min-w-full">
                <div className="flex items-end gap-0.5 pb-1 pl-[148px]">
                  {dates.map((d) => <span key={d} title={hol.get(d)} className={cn("w-6 shrink-0 text-center text-[9px] leading-3 text-ink-3", hol.has(d) && "font-semibold text-extra")}>{d.slice(8)}</span>)}
                </div>
                {grid.map((p) => (
                  <div key={p.personId} className="flex items-center gap-0.5 py-px">
                    <span className="w-[148px] shrink-0 truncate pr-2 text-[12px]">{p.name}<span className="ml-1 text-[10px] text-ink-3">{p.level ?? ""}</span></span>
                    {dates.map((d) => <Cell key={d} c={p.cells.get(d)} date={d} />)}
                  </div>
                ))}
                <div className="flex items-center gap-0.5 pt-2">
                  <span className="w-[148px] shrink-0 pr-2 text-[11px] font-semibold text-ink-2">Away that day</span>
                  {coverage.map((d) => <span key={d.date} title={`${d.riskPct}% of the team`} className={cn("w-6 shrink-0 text-center text-[10px] tabular-nums", d.flagged ? "font-semibold text-leave" : "text-ink-3")}>{d.atRisk || ""}</span>)}
                </div>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

const STATUS_KIND: Record<string, TagKind> = { approved: "edited", pending: "warn", unknown: "warn", rejected: "leave", "roster only": "neutral" };
function UpcomingList({ items }: { items: UpcomingLeave[] }) {
  return (
    <ul className="divide-y divide-line rounded-[14px] border border-line">
      {items.map((u) => (
        <li key={`${u.personId}${u.from}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 text-[13px]">
          <span className="min-w-0 flex-1 font-semibold">{u.name} <span className="font-normal text-ink-2">· {podName(u.pod)}</span></span>
          <span className="tabular-nums text-ink-2">{range(u.from, u.to)}</span>
          <Tag kind={u.half ? "half" : "leave"}>{u.half ? "Half day" : `${u.days} ${u.days === 1 ? "day" : "days"}`}</Tag>
          <Tag kind={STATUS_KIND[u.status] ?? "neutral"}>{u.status === "unknown" ? "unclear" : u.status}</Tag>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ C. requests and compliance

export function RequestsView({ c, from, to }: { c: Compliance; from: string; to: string }) {
  const early = from < "2026-08-01";
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat value={c.total} label={`Requests raised · ${num(c.requestedDays)} days requested`} />
        <Stat value={c.byStatus.approved ?? 0} label={`Approved · ${c.byStatus.rejected ?? 0} rejected · ${(c.byStatus.pending ?? 0) + (c.byStatus.unknown ?? 0)} open`} />
        <Stat value={`${c.sameDayRate}%`} label={`Same-day: raised on or after the day (${c.sameDay})`} tone={c.sameDayRate > 25 ? "leave" : undefined} />
        <Stat value={c.avgNoticeDays === null ? "–" : `${c.avgNoticeDays} d`} label={`Average notice · ${c.backdated} backdated (${c.backdatedRate}%)`} />
      </div>
      <Card title="Does the roster agree with approved requests?" hint={`Approved leave days between ${shortDate(from)} and ${shortDate(to)} that the roster also shows as leave or half day.`}>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-[32px] font-light leading-10">{c.approvedDays ? `${c.matchRate}%` : "–"}</p>
          <p className="text-[13px] text-ink-2">{c.matchedDays} of {c.approvedDays} approved days match.</p>
          <Tag kind={early ? "warn" : "edited"}>{early ? "Lower confidence: January to July rosters match about 73%" : "Higher confidence period"}</Tag>
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Waiting for approval" hint="Pending or unclear requests in the period.">
          {c.pending.length ? <ul className="divide-y divide-line text-[13px]">{c.pending.slice(0, 15).map((q, i) => <li key={i} className="flex items-center gap-3 py-2"><span className="flex-1 font-semibold">{q.name}</span><span className="text-ink-2">{range(q.fromDate, q.toDate)}</span><Tag kind="warn">{q.type.replaceAll("_", " ")}</Tag></li>)}</ul> : <Empty>Nothing waiting.</Empty>}
        </Card>
        <Card title="Same-day or backdated" hint="Raised on or after the leave started. Newest first.">
          {c.flaggedThisPeriod.length ? <ul className="divide-y divide-line text-[13px]">{c.flaggedThisPeriod.slice(0, 12).map((q, i) => <li key={i} className="flex items-center gap-3 py-2"><span className="flex-1 font-semibold">{q.name}</span><span className="text-ink-2">{shortDate(q.fromDate)}, raised {shortDate(q.raisedOn)}</span>{q.backdated && <Tag kind="leave">backdated</Tag>}</li>)}</ul> : <Empty>None in this period.</Empty>}
        </Card>
        <Card title="On the roster, no approved request" hint={`${num(c.unraisedDays)} leave days. Worth asking whether a request was raised.`}>
          {c.unraised.length ? <ul className="divide-y divide-line text-[13px]">{c.unraised.map((u) => <li key={u.name} className="flex items-center gap-3 py-2"><span className="flex-1 font-semibold">{u.name}</span><span className="text-ink-2">{podName(u.pod)}</span><span className="tabular-nums">{u.days} {u.days === 1 ? "day" : "days"}</span></li>)}</ul> : <Empty>Every leave day has an approved request.</Empty>}
        </Card>
        <Card title="Approved, not on the roster" hint="The request is approved but the roster shows that day as something else.">
          {c.approvedNotInRoster.length ? <ul className="divide-y divide-line text-[13px]">{c.approvedNotInRoster.slice(0, 15).map((m, i) => <li key={i} className="flex items-center gap-3 py-2"><span className="flex-1 font-semibold">{m.name}</span><span className="text-ink-2">{shortDate(m.date)}</span><Tag>{m.rosterStatus.replaceAll("_", " ")}</Tag></li>)}</ul> : <Empty>No mismatches.</Empty>}
        </Card>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ D. balances

export function BalancesView({ b }: { b: BalanceView }) {
  if (!b.tracked) return <Empty>No leave balances are loaded.</Empty>;
  const kind = { negative: "leave", zero: "warn", low: "warn" } as const;
  const label = { negative: "Below zero", zero: "Zero left", low: `Under ${b.lowBelow} days` };
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat value={b.exceptions.filter((e) => e.kind === "negative").length} label="Below zero" tone="leave" />
        <Stat value={b.exceptions.filter((e) => e.kind === "zero").length} label="Exactly zero" />
        <Stat value={b.exceptions.filter((e) => e.kind === "low").length} label={`Under ${b.lowBelow} days left`} />
        <Stat value={b.missing.length} label="Active people with no balance on file" />
      </div>
      <Card title="Balance exceptions" hint={`As of ${b.asOf ? shortDate(b.asOf) : "the last sheet update"}. Net days: negative means leave taken. There is no year-end estimate because the accrual rule is not in the data.`}>
        {b.exceptions.length ? (
          <Table head={["Person", "Left now", "Entitlement", "Carried forward", "Status"]}>
            {b.exceptions.map((e) => (
              <tr key={e.personId} className="border-t border-line">
                <td className="py-2.5"><p className="font-semibold">{e.name}</p><p className="text-[11px] text-ink-2">{podName(e.pod)}</p></td>
                <td className={cn("text-right tabular-nums text-[15px]", e.available < 0 && "font-semibold text-leave")}>{num(e.available)}</td>
                <td className="text-right tabular-nums">{num(e.entitlement)}</td><td className="text-right tabular-nums">{num(e.carryForward)}</td>
                <td className="text-right"><Tag kind={kind[e.kind]}>{label[e.kind]}</Tag></td>
              </tr>
            ))}
          </Table>
        ) : <Empty>Nobody is low on balance.</Empty>}
        {b.mismatches > 0 && <p className="mt-4 rounded-[14px] bg-extra-bg px-3.5 py-2.5 text-[12px] text-extra">{b.mismatches} rows where the sheet's balance differs from its own monthly numbers. The sheet's figure is shown.</p>}
      </Card>
      {b.missing.length > 0 && (
        <Card title="No balance on file" hint="Active people in this scope who are not in the balance tracker. Their leave cannot be checked.">
          <p className="text-[13px] leading-6 text-ink-2">{b.missing.map((m) => m.name).join(", ")}</p>
        </Card>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ E. late and early

export function SlackView({ s }: { s: SlackStats }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat value={s.lateLogins} label="Late logins announced in Slack" tone="leave" />
        <Stat value={s.earlyLogoffs} label="Early logoffs announced" />
        <Stat value={s.totalMins} label={`Minutes off in total · ${s.avgMinsPerEvent ?? "–"} per event`} />
        <Stat value={`${s.rate}%`} label="Events per scheduled day" />
      </div>
      <p className="rounded-[14px] bg-sunken px-4 py-3 text-[12px] leading-5 text-ink-2">This is from Slack announcements. The roster's own late mark is a different source and is not mixed in here; see the data notes below. {s.blankMins > 0 && `${s.blankMins} announcements gave no time, so they add to counts but not to minutes.`}</p>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Most late or early" hint="Active people only.">
          {s.top.length ? <Table head={["Person", "Team", "Late", "Early", "Avg min"]}>{s.top.map((p) => <tr key={p.name} className="border-t border-line"><td className="py-2.5 font-semibold">{p.name}</td><td className="text-ink-2">{podName(p.pod)}</td><td className="text-right tabular-nums">{p.late}</td><td className="text-right tabular-nums">{p.early}</td><td className="text-right tabular-nums">{p.avgMins ?? "–"}</td></tr>)}</Table> : <Empty>No events in this period.</Empty>}
        </Card>
        <Card title="By shift">
          <Table head={["Shift", "Late", "Early", "Minutes", "Rate"]}>{s.byShift.map((x) => <tr key={x.shift} className="border-t border-line"><td className="py-2.5 font-semibold">{x.shift}</td><td className="text-right tabular-nums">{x.late}</td><td className="text-right tabular-nums">{x.early}</td><td className="text-right tabular-nums">{x.mins}</td><td className="text-right tabular-nums">{x.rate}%</td></tr>)}</Table>
        </Card>
        <Card title="Repeating on a shift" hint="Three or more events for the same person and shift.">
          {s.repeatByShift.length ? <ul className="divide-y divide-line text-[13px]">{s.repeatByShift.map((r) => <li key={r.name + r.shift} className="flex items-center gap-3 py-2"><span className="flex-1 font-semibold">{r.name}</span><span className="text-ink-2">{r.shift}</span><span className="tabular-nums">{r.count}×</span></li>)}</ul> : <Empty>No repeats.</Empty>}
        </Card>
        <Card title="Near leave or a week off" hint="Late or early on a day the roster shows leave, half day or week off. Often a date or roster slip.">
          {s.nearLeave.length ? <ul className="divide-y divide-line text-[13px]">{s.nearLeave.map((n, i) => <li key={i} className="flex items-center gap-3 py-2"><span className="flex-1 font-semibold">{n.name}</span><span className="text-ink-2">{shortDate(n.date)}</span><Tag>{n.rosterStatus.replaceAll("_", " ")}</Tag></li>)}</ul> : <Empty>None.</Empty>}
        </Card>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ F. data quality

export function QualityFooter({ q }: { q: Quality }) {
  const items: [string, string][] = [
    ["Roster vs approved requests", q.matchRate === null ? "no overlap in this period" : `${q.matchRate}% match (about 73% for January to July)`],
    ["People without a joined date", String(q.missingJoined)],
    ["Former staff with an estimated exit date", String(q.estimatedExits)],
    ["Active people without a balance", String(q.missingBalances)],
    ["Slack events without minutes", String(q.blankMinutes)],
    ["Roster late mark with no Slack event", String(q.rosterLateNoSlack)],
    ["Slack late login with no roster late mark", String(q.slackLateNoRoster)],
    ["Requests loaded through", q.requestsThrough ? shortDate(q.requestsThrough) + " (later ones are not loaded)" : "–"],
    ["Balances as of", q.balancesAsOf ? shortDate(q.balancesAsOf) : "–"],
  ];
  return (
    <details className="mt-8 rounded-[18px] border border-line bg-surface px-5 py-3 text-[13px]">
      <summary className="cursor-pointer font-semibold">About this data</summary>
      <dl className="mt-3 grid gap-x-8 gap-y-1.5 md:grid-cols-2">
        {items.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-1.5"><dt className="text-ink-2">{k}</dt><dd className="text-right tabular-nums">{v}</dd></div>)}
      </dl>
      <p className="mt-3 text-[12px] leading-5 text-ink-2">Production may hold newer roster edits for 1 and 2 October that are not in this copy.</p>
    </details>
  );
}
