// Route /roster: the roster for a date in board, table or week view, with staffing, rule violations and the override
// panel.
import { requireSession } from "@/core/auth";
import { addDays, isISODate, longDate, mondayOf, nowMinutesIST, shortDate, todayIST } from "@/core/dates";
import { TopBar } from "@/core/shell/TopBar";
import { getRosterDay, getRosterRange, getStaffing, getViolations } from "@/modules/roster/queries";
import { getPublished } from "@/modules/slots/queries";
import { RosterView, type View } from "@/modules/roster/components/RosterView";

export default async function RosterPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const today = todayIST();
  const date = isISODate(sp.date) ? sp.date : today;
  const view: View = sp.view === "table" || sp.view === "week" ? sp.view : "board";
  const monday = mondayOf(date);

  const prevDate = addDays(date, -1);
  const [rows, prevRows, staffing, violations, weekRows, slots] = await Promise.all([
    getRosterDay(date),
    view === "board" ? getRosterDay(prevDate) : Promise.resolve([]), // yesterday, for the pull list
    getStaffing(date),
    getViolations(date),
    view === "week" ? getRosterRange(monday, addDays(monday, 6)) : Promise.resolve([]),
    getPublished(today),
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
        slots={slots}
        now={{ today, minute: nowMinutesIST() }}
      />
      <RosterView date={date} today={today} view={view} user={session.name} rows={rows} prevRows={prevRows} prevDate={prevDate} weekRows={weekRows}
        monday={monday} staffing={staffing} violations={violations} />
    </>
  );
}
