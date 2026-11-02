// Route /slots: TL query slots for a day. Which TLs are on duty, the order being arranged, and the published slots.
import { isISODate, longDate, nowMinutesIST, todayIST } from "@/core/dates";
import { TopBar } from "@/core/shell/TopBar";
import { getDutyTLs, getPublished } from "@/modules/slots/queries";
import { SlotBoard } from "@/modules/slots/components/SlotBoard";

export default async function SlotsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const today = todayIST();
  const date = isISODate(sp.date) ? sp.date : today;
  const now = nowMinutesIST();
  const [{ onDuty, off }, published, todaySlots] = await Promise.all([getDutyTLs(date), getPublished(date), date === today ? Promise.resolve(null) : getPublished(today)]);
  const slots = todaySlots ?? published;
  return (
    <>
      <TopBar title="TL Slots" subtitle="Query duty · 10 AM to 7 PM, 7 to 9 PM for 12-9 TLs" date={date} dateLabel={longDate(date)}
        hrefFor={(d) => `/slots?date=${d}`} slots={slots} now={{ today, minute: now }} />
      {/* key resets draft state when the date or the published board changes */}
      <SlotBoard key={`${date}-${published.map((p) => p.personId).join(".")}-${published[0]?.publishedAt ?? ""}`}
        date={date} today={today} onDuty={onDuty} off={off} published={published} nowMinute={now} />
    </>
  );
}
