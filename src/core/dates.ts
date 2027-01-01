// Everything is in IST. Vercel runs in UTC, so never use the server's local date.
export const TZ = "Asia/Kolkata";

const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const hm = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

/** Today's date in IST as YYYY-MM-DD. */
export function todayIST(now = new Date()): string {
  return ymd.format(now);
}

/** Minutes since midnight IST. */
export function nowMinutesIST(now = new Date()): number {
  const [h, m] = hm.format(now).split(":").map(Number);
  return (h % 24) * 60 + m;
}

export function isISODate(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** True for Saturday and Sunday. */
export function isWeekend(iso: string): boolean {
  const dow = new Date(iso + "T00:00:00Z").getUTCDay();
  return dow === 0 || dow === 6;
}

/** Monday of the ISO week containing `iso`. */
export function mondayOf(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7; // 0 = Monday
  return addDays(iso, -dow);
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function dayParts(iso: string) {
  const d = new Date(iso + "T00:00:00Z");
  return { dow: DOW[d.getUTCDay()], day: d.getUTCDate(), month: MON[d.getUTCMonth()], year: d.getUTCFullYear() };
}

/** "Wed, 30 Sep 2026" */
export function longDate(iso: string): string {
  const p = dayParts(iso);
  return `${p.dow}, ${p.day} ${p.month} ${p.year}`;
}

/** "Wed, 30 Sep" */
export function shortDate(iso: string): string {
  const p = dayParts(iso);
  return `${p.dow}, ${p.day} ${p.month}`;
}

const stamp = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** "26 Dec, 9:41 am" in IST */
export const fmtStamp = (at: Date | string): string => stamp.format(new Date(at));

/** 630 -> "10:30 AM" */
export function fmtMinutes(m: number): string {
  let h = Math.floor(m / 60);
  const mm = m % 60;
  const ap = h >= 12 ? "PM" : "AM";
  if (h > 12) h -= 12;
  if (h === 0) h = 12;
  return `${h}:${String(mm).padStart(2, "0")} ${ap}`;
}

/** "10:30:00" (Postgres time) -> 630 */
export function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
