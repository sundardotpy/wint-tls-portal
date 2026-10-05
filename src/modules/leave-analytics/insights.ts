// Turns the numbers into short sentences a TL can act on. Each insight says what is happening, how big it is, and what to do.
import { dayParts, shortDate } from "@/core/dates";
import { WEEKDAYS, WEEKDAYS_FULL, type AttendanceStats, type BalanceStat, type ForecastDay, type LateStats, type Patterns, type PodStats, type TenureBand, type WeekdayAverage } from "./model";
import type { RequestRow } from "./types";

export type InsightView = "forecast" | "teams" | "late" | "patterns" | "balances";
export type Insight = {
  id: string;
  view: InsightView;
  /** watch: needs attention. good: fine. info: context. */
  tone: "watch" | "good" | "info";
  headline: string;
  detail: string;
  action?: string;
};

export type StoryInput = {
  headcount: number;
  forecast: ForecastDay[];
  weeksOfHistory: number;
  weekdays: WeekdayAverage[];
  pods: PodStats[];
  requests: RequestRow[];
  late: LateStats;
  patterns: Patterns;
  balances: BalanceStat[];
  tenure: TenureBand[];
  attendance?: AttendanceStats;
};

const full = (short: string) => WEEKDAYS_FULL[WEEKDAYS.indexOf(short as (typeof WEEKDAYS)[number])] ?? short;
const whole = (n: number) => String(Math.round(n));
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const teamLabel = (pod: string) => (pod === "TLs" ? "The TLs" : `${pod}'s team`);

export function buildStory(i: StoryInput): Insight[] {
  const out: Insight[] = [];
  const realPods = i.pods.filter((p) => p.pod !== "TLs" && p.pod !== "Unassigned");

  // Forecast
  if (i.forecast.length && i.headcount > 0) {
    const peak = i.forecast.reduce((a, b) => (b.expected > a.expected ? b : a));
    const low = Math.min(...i.forecast.map((d) => d.expected));
    const pct = Math.round((peak.expected / i.headcount) * 100);
    out.push({
      id: "forecast", view: "forecast", tone: pct >= 12 ? "watch" : "info",
      headline: `Expect ${whole(low)} to ${whole(peak.expected)} people on leave each day next week. ${full(peak.weekday)} is the heaviest.`,
      detail: `${full(peak.weekday)} ${dayParts(peak.date).day} could be about ${pct}% of the floor (${i.headcount} people). This comes from the same weekday over the last ${i.weeksOfHistory} weeks, scaled to today's team size.`,
      action: `Check cover for ${shortDate(peak.date)} before approving more leave for it.`,
    });
  }

  // Weekday shape
  const wd = i.weekdays.filter((d) => d.days > 0).sort((a, b) => b.average - a.average);
  if (wd.length >= 4) {
    const [a, b] = wd, last = wd[wd.length - 1];
    out.push({
      id: "weekday", view: "forecast", tone: "info",
      headline: `${full(a.weekday)}s and ${full(b.weekday)}s are the heaviest leave days; ${full(last.weekday)}s are the lightest.`,
      detail: `On average ${num(a.average)} leave days on a ${full(a.weekday)} and ${num(b.average)} on a ${full(b.weekday)}, against ${num(last.average)} on a ${full(last.weekday)}. Holidays are left out.`,
      action: `Be stricter with approvals on ${full(a.weekday)}s and ${full(b.weekday)}s; ${full(last.weekday)}s have room.`,
    });
  }

  // Same-day requests
  const real = i.requests.filter((r) => (r.type === "full_day" || r.type === "half_day") && r.status !== "rejected");
  if (real.length >= 10) {
    const same = real.filter((r) => r.raisedOn >= r.fromDate);
    const pct = Math.round((same.length / real.length) * 100);
    const byPod = new Map<string, number>();
    for (const r of same) byPod.set(r.pod, (byPod.get(r.pod) ?? 0) + 1);
    const worst = [...byPod.entries()].filter(([p]) => p !== "TLs" && p !== "Unassigned").sort((a, b) => b[1] - a[1])[0];
    out.push({
      id: "same-day", view: "teams", tone: pct >= 40 ? "watch" : "good",
      headline: `${pct}% of leave requests are raised on the day itself.`,
      detail: `${same.length} of ${real.length} requests. Leave raised a day ahead can be covered; leave raised that morning cannot.${worst ? ` ${teamLabel(worst[0])} raised the most (${worst[1]}).` : ""}`,
      action: pct >= 40 ? "Ask associates to raise leave the evening before wherever they can." : undefined,
    });
  }

  // Team gap
  if (realPods.length >= 2) {
    const sorted = [...realPods].sort((a, b) => b.leaveRate - a.leaveRate);
    const hi = sorted[0], lo = sorted[sorted.length - 1];
    const gap = hi.leaveRate - lo.leaveRate;
    const who = hi.top.slice(0, 2).map((t) => `${t.name} (${num(t.leave)} days)`);
    out.push({
      id: "team-gap", view: "teams", tone: gap >= 3 ? "watch" : "good",
      headline: gap >= 3 ? `${teamLabel(hi.pod)} lost ${hi.leaveRate}% of working days to leave, against ${lo.leaveRate}% in ${teamLabel(lo.pod)}.` : `Leave is spread evenly: every team is between ${lo.leaveRate}% and ${hi.leaveRate}% of working days.`,
      detail: gap >= 3 ? `The most leave in ${teamLabel(hi.pod)} is ${list(who)}. A few people explain much of the gap.` : "No team is carrying a noticeably heavier load.",
      action: gap >= 3 ? `Plan cover for ${teamLabel(hi.pod)} first, and look at whether ${hi.top[0]?.name} needs support.` : undefined,
    });
  }

  // Balances
  const active = i.balances;
  if (active.length) {
    const over = active.filter((b) => b.status === "overdrawn");
    const pace = active.filter((b) => b.status === "on_pace_to_run_out");
    out.push({
      id: "balances", view: "balances", tone: over.length || pace.length ? "watch" : "good",
      headline: over.length || pace.length
        ? `${plural(over.length, "person has", "people have")} used more leave than they have, and ${pace.length} more ${pace.length === 1 ? "is" : "are"} on pace to run out before December.`
        : "Everyone has enough leave to reach December at their current pace.",
      detail: [
        over.length ? `Over the limit: ${list(over.slice(0, 5).map((b) => `${b.name} (${num(b.available)} days)`))}.` : "",
        pace.length ? `On pace to run out: ${list(pace.slice(0, 5).map((b) => b.name))}${pace.length > 5 ? ` and ${pace.length - 5} more` : ""}.` : "",
      ].filter(Boolean).join(" ") || "No one is close.",
      action: over.length || pace.length ? "Talk to them before approving more paid leave. Extra days worked add to a balance." : undefined,
    });
  }

  // Late marking
  if (i.late.total > 0) {
    const sorted = i.late.people;
    let cum = 0, k = 0;
    for (const p of sorted) { cum += p.lates; k++; if (cum >= i.late.total / 2) break; }
    const day = i.late.byWeekday.indexOf(Math.max(...i.late.byWeekday));
    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
    const wk = i.late.weeks.filter((w) => w.worked > 0);
    const avg = wk.length ? Math.round(i.late.total / wk.length) : 0;
    out.push({
      id: "late", view: "late", tone: i.late.rate >= 12 || (i.late.trend ?? 0) > 15 ? "watch" : "info",
      headline: `About ${avg} late marks a week (${i.late.rate}% of days worked)${i.late.trend === null ? "" : `, ${i.late.trend > 0 ? `up ${i.late.trend}%` : i.late.trend < 0 ? `down ${Math.abs(i.late.trend)}%` : "flat"} on the previous month`}.`,
      detail: `${days[day]} is the worst day. Half of all late marks come from ${plural(k, "person", "people")}: ${list(sorted.slice(0, Math.min(k, 4)).map((p) => `${p.name} (${p.lates})`))}${k > 4 ? ", among others" : ""}.`,
      action: `Start with the ${Math.min(k, 5)} people at the top of the list; the rest is background noise.`,
    });
  }

  // Slack attendance messages
  const a = i.attendance;
  if (a && a.lateLogins + a.earlyLogoffs > 0) {
    const top = a.people.slice(0, 3);
    const day = a.byWeekday.indexOf(Math.max(...a.byWeekday));
    const common = a.commonMins[0];
    out.push({
      id: "attendance", view: "late", tone: "info",
      headline: `${plural(a.lateLogins, "late login")} and ${plural(a.earlyLogoffs, "early logoff")} announced in Slack since ${shortDate(a.from ?? "")}.`,
      detail: `${WEEKDAYS_FULL[day]} is the busiest day.${common ? ` The most common is ${common.mins} minutes (${common.count} times).` : ""}${top.length ? ` Most announcements: ${list(top.map((p) => `${p.name} (${p.total})`))}.` : ""}`,
      action: "Late logins announced in advance are fine; repeat early logoffs from the same people are worth a word.",
    });
  }

  // Patterns
  if (i.patterns.weekdayHabits.length) {
    const h = i.patterns.weekdayHabits;
    out.push({
      id: "weekday-habit", view: "patterns", tone: "info",
      headline: `${plural(h.length, "person takes", "people take")} most of their leave on the same weekday.`,
      detail: `For example ${list(h.slice(0, 3).map((x) => `${x.name} on ${full(x.weekday)}s (${x.count} of ${x.total})`))}.`,
      action: "It may be a standing commitment. If so, set their week off to match instead of approving it day by day.",
    });
  }
  const ah = i.patterns.afterHoliday;
  if (ah.holidays > 0 && ah.normalDayAverage > 0) {
    const lift = ah.leaveOnThoseDays / ah.normalDayAverage;
    out.push({
      id: "after-holiday", view: "patterns", tone: lift >= 1.25 ? "watch" : "good",
      headline: lift >= 1.25 ? `Leave jumps after a holiday: ${num(ah.leaveOnThoseDays)} a day against ${num(ah.normalDayAverage)} on a normal day.` : `Holidays do not push leave up: ${num(ah.leaveOnThoseDays)} a day after one, against ${num(ah.normalDayAverage)} on a normal day.`,
      detail: `Based on ${plural(ah.holidays, "holiday")} with a roster for the day after.`,
      action: lift >= 1.25 ? "Hold more cover for the day after the next holiday." : undefined,
    });
  }
  if (i.patterns.streaks.length) {
    const st = i.patterns.streaks;
    out.push({
      id: "streaks", view: "patterns", tone: "info",
      headline: `${plural(st.length, "stretch")} of 3 or more leave days in a row.`,
      detail: `Longest: ${list(st.slice(0, 3).map((x) => `${x.name} (${x.days} days from ${shortDate(x.from)})`))}.`,
      action: "Long stretches are the hardest to cover. Ask for them a week ahead.",
    });
  }

  // Tenure
  const [fresh, mid, senior] = i.tenure;
  if (fresh && senior && fresh.workedDays > 50 && senior.workedDays > 50) {
    const diff = fresh.per100 - senior.per100;
    out.push({
      id: "tenure", view: "teams", tone: Math.abs(diff) >= 2 ? "info" : "good",
      headline: Math.abs(diff) < 1 ? "New joiners take about the same leave as everyone else." : `People in their first 3 months take ${diff > 0 ? "more" : "less"} leave than those who have been here 6 months or more.`,
      detail: `${fresh.per100} leave days per 100 days on the roster in the first 3 months, ${mid ? `${mid.per100} at 3 to 6 months, ` : ""}and ${senior.per100} after 6 months.`,
      action: diff >= 2 ? "Check in with new joiners early; frequent leave in the first months is worth a conversation." : undefined,
    });
  }

  const order = { watch: 0, info: 1, good: 2 } as const;
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
