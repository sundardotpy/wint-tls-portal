import { requireSession } from "@/core/auth";
import { addDays, isISODate, longDate, mondayOf, nowMinutesIST, shortDate, todayIST } from "@/core/dates";
import { TopBar } from "@/core/shell/TopBar";
import { getRosterDay, getRosterRange, getStaffing, getViolations } from "@/modules/roster/queries";
import { getOnSlot } from "@/modules/slots/queries";
import { RosterView, type View } from "@/modules/roster/components/RosterView";

export default async function RosterPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const today = todayIST();
  const date = isISODate(sp.date) ? sp.date : today;
  const view: View = sp.view === "table" || sp.view === "week" ? sp.view : "board";
  const monday = mondayOf(date);

  const [rows, staffing, violations, weekRows, onSlot] = await Promise.all([
    getRosterDay(date),
    getStaffing(date),
    getViolations(date),
    view === "week" ? getRosterRange(monday, addDays(monday, 6)) : Promise.resolve([]),
    getOnSlot(today, nowMinutesIST()),
  ]);

  return (
    <>
      <TopBar
        title="Roster"
        subtitle="Who is on what, today"
        date={view === "week" ? monday : date}
        hrefFor={(d) => `/roster?date=${d}&view=${view}`}
        step={view === "week" ? 7 : 1}
        dateLabel={view === "week" ? `${shortDate(monday)} to ${shortDate(addDays(monday, 6))}` : longDate(date)}
        onSlot={onSlot}
      />
      <RosterView date={date} today={today} view={view} user={session.name} rows={rows} weekRows={weekRows}
        monday={monday} staffing={staffing} violations={violations} />
    </>
  );
}
