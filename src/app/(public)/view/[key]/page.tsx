// Public read-only roster for associates, at /view/<ROSTER_VIEW_KEY>. A wrong key, or no key set, is a 404.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getControls } from "@/core/config";
import { addDays, isISODate, mondayOf, todayIST } from "@/core/dates";
import { PublicRosterView, type PublicView } from "@/modules/roster/components/PublicRosterView";
import { clampDate, inWindow, publicWindow, toPublicRow, viewKeyOk } from "@/modules/roster/public";
import { getRosterDay, getRosterRange } from "@/modules/roster/queries";

// Read-only roster for associates, opened with a link and no login: /view/<ROSTER_VIEW_KEY>.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team roster", robots: { index: false, follow: false } };

export default async function PublicRosterPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { key } = await params;
  const c = await getControls();
  if (!c.PUBLIC_ROSTER || !viewKeyOk(key, process.env.ROSTER_VIEW_KEY)) notFound(); // switched off, or a wrong or missing key, looks like any other missing page

  const sp = await searchParams;
  const today = todayIST();
  const shown = publicWindow(today, c.PUBLIC_DAYS_BACK, c.PUBLIC_DAYS_AHEAD);
  const date = clampDate(isISODate(sp.date) ? sp.date : today, shown);
  const view: PublicView = sp.view === "table" || sp.view === "week" ? sp.view : "board";
  const monday = mondayOf(date);

  const [rows, weekRows] = await Promise.all([
    getRosterDay(date),
    view === "week" ? getRosterRange(monday, addDays(monday, 6)) : Promise.resolve([]),
  ]);

  return (
    <PublicRosterView
      base={`/view/${key}`} date={date} today={today} view={view} monday={monday} min={shown.min} max={shown.max}
      rows={rows.map(toPublicRow)} weekRows={weekRows.filter((r) => inWindow(r.date, shown)).map(toPublicRow)}
    />
  );
}
