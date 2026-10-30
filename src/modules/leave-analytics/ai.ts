// Sends a cleaned, aggregated summary (no raw rows, no Slack text) to Ollama and asks it to write the forecast and the
// patterns in plain words. Only runs when someone clicks "Run analysis".
import { z } from "zod";
import { addDays } from "@/core/dates";
import { leaveByDate } from "./model";
import type { Analytics } from "./data";
import { buildExtras } from "./ai-extras";

/** The cleaned data the model gets. Every number is already computed; the model explains and projects, it does not count. */
export function buildPayload(a: Analytics) {
  const byDate = leaveByDate(a.history);
  const last56 = Array.from({ length: 56 }, (_, i) => addDays(a.lastDone, i - 55)).map((date) => ({ date, leave: byDate.get(date) ?? 0 }));
  const holidaysAhead = a.holidays.filter((h) => h.date >= a.today && h.date <= addDays(a.nextMonday, 27)).map((h) => ({ date: h.date, name: h.name }));
  const o = a.overview;
  const person = a.filters.person ? a.options.people.find((p) => p.id === a.filters.person)?.name ?? null : null;
  return {
    asOf: a.today,
    // The question being asked. Everything below is limited to it; nothing outside it is sent.
    scope: { period: { from: a.filters.from, to: a.filters.to }, team: a.filters.team === "all" ? "everyone" : a.filters.team, person },
    team: { headcount: a.headcount, historyWeeks: a.weeks, leaveDaysSoFar: o.kpis.leaveDays, leaveRatePct: o.kpis.leaveRate, sameDayRequestShare: o.kpis.sameDayShare },
    nextWeekModel: a.forecast.days.map((d) => ({ date: d.date, weekday: d.weekday, expectedLeave: d.expected, low: d.low, high: d.high, alreadyBooked: d.booked, holiday: d.holiday, dayAfterHoliday: d.afterHoliday })),
    weekdayLeave: a.weekdays.map((w) => ({ weekday: w.weekday, averagePeopleOut: w.average, pctOfScheduledOut: w.rate })),
    dailyLeaveLast8Weeks: last56,
    monthly: o.months.map((m) => ({ month: m.month, leaveDays: m.leave, peak: m.peak })),
    holidaysAhead,
    patterns: {
      weekdayHabits: a.pat.weekdayHabits.slice(0, 8).map((h) => ({ person: h.name, weekday: h.weekday, leaves: h.total, onThatWeekday: h.count, scheduledDaysOnThatWeekday: h.scheduled, leavePctOfThoseDays: Math.round((h.count / Math.max(1, h.scheduled)) * 100) })),
      afterHoliday: { avgLeaveDayAfterHoliday: a.pat.afterHoliday.leaveOnThoseDays, avgLeaveNormalDay: a.pat.afterHoliday.normalDayAverage, people: a.pat.afterHoliday.people.slice(0, 5).map((p) => ({ person: p.name, times: p.count })) },
      longRuns: a.pat.streaks.slice(0, 5).map((s) => ({ person: s.name, from: s.from, to: s.to, days: s.days })),
    },
    late: { ratePct: a.late.rate, trendPctLast4Weeks: a.late.trend, byWeekday: a.late.byWeekday, topPeople: a.late.people.slice(0, 5).map((p) => ({ person: p.name, lates: p.lates, ratePct: p.rate })) },
    ...buildExtras(a),
    byLevel: o.levels,
    balances: { overdrawn: o.overdrawn.map((b) => ({ person: b.name, available: b.available })) },
  };
}

const SYSTEM = `You are an operations analyst for a customer-experience team at a fintech. You write for team leads who are not data people.
Use only the numbers in the JSON the user sends. The "scope" says what the data covers (a period, a team, maybe one person); stay inside it.
A week off is not leave. Weekly offs rotate, so Saturday and Sunday are normal working days for some people and off days for others; figures
are leave per person who was scheduled to work, and people who left or moved department are already excluded. Never describe a week off as leave.
If scope.person is set the data is about one person: "expectedLeave" is then the chance (0 to 1) they are out that day, so say it that way. Never invent people, dates or figures. Plain, short sentences. No jargon, no hedging filler.
Also in the data: coverageNext14Days (name any day above 30% away), sameDayRequests (clusters by weekday, person and month end), halfDays (which half, which weekday, who), leaveNextToWeekOffOrHoliday (leave that bridges a week off or holiday), and lateAndEarlyByShift. Use them for patterns and actions only when the numbers are clear; ignore a figure that is tiny.
Never forecast a balance or say when someone will run out of leave; there is no data to support it.
"leave" means leave days (a half day is 0.5). The numbers in nextWeekModel come from a statistical model; you may adjust them up or down
when holidays, the day after a holiday, recent trend, or already-booked leave justify it, and you must say why in one short sentence.
Reply with JSON only, in exactly this shape:
{"headline": string,
 "forecast": [{"date": "YYYY-MM-DD", "level": "quiet"|"normal"|"heavy", "expected": number, "note": string}],   // one entry per day of nextWeekModel, same order; if the scope has no forecast to give, use []
 "patterns": [{"title": string, "detail": string, "people": [string]}],   // 3 to 5, most useful first, only patterns the data supports
 "actions": [string],   // 2 to 4 concrete things a team lead should do this week
 "caveats": [string]}   // 0 to 2 honest limits of the data`;

const Out = z.object({
  headline: z.string(),
  forecast: z.array(z.object({ date: z.string(), level: z.enum(["quiet", "normal", "heavy"]).catch("normal"), expected: z.coerce.number(), note: z.string().catch("") })),
  patterns: z.array(z.object({ title: z.string(), detail: z.string(), people: z.array(z.string()).catch([]) })).catch([]),
  actions: z.array(z.string()).catch([]),
  caveats: z.array(z.string()).catch([]),
});
export type AiResult = z.infer<typeof Out>;

const stripFence = (s: string) => s.trim().replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();

/** `cfg` carries the host and model from the admin page; without it the environment variables are used. */
export async function askOllama(payload: ReturnType<typeof buildPayload>, key: string | undefined, cfg?: { host?: string; model?: string }): Promise<{ ok: true; result: AiResult; model: string } | { ok: false; error: string }> {
  if (!key) return { ok: false, error: "No API key. Add your Ollama key in Settings." };
  const host = (cfg?.host || process.env.OLLAMA_HOST || "https://ollama.com").replace(/\/$/, "");
  const model = cfg?.model || process.env.OLLAMA_MODEL || "gpt-oss:120b";
  let res: Response;
  try {
    res = await fetch(`${host}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model, stream: false, format: "json", options: { temperature: 0.2 },
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: `Data:\n${JSON.stringify(payload)}` }],
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === "TimeoutError" ? "The AI took too long. Try again." : "Could not reach the AI service." };
  }
  if (!res.ok) return { ok: false, error: res.status === 401 || res.status === 403 ? "Ollama rejected your API key. Add a new one in Settings." : `The AI service answered ${res.status}.` };
  try {
    const body = (await res.json()) as { message?: { content?: string } };
    const parsed = Out.safeParse(JSON.parse(stripFence(body.message?.content ?? "")));
    if (!parsed.success) return { ok: false, error: "The AI answered in a shape we could not read. Try again." };
    return { ok: true, result: parsed.data, model };
  } catch {
    return { ok: false, error: "The AI answered in a shape we could not read. Try again." };
  }
}
