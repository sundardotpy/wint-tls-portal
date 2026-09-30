import { isISODate, longDate, nowMinutesIST, todayIST } from "@/core/dates";
import { TopBar } from "@/core/shell/TopBar";
import { getDutyTLs, getOnSlot, getPublished } from "@/modules/slots/queries";
import { SlotBoard } from "@/modules/slots/components/SlotBoard";

export default async function SlotsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const today = todayIST();
  const date = isISODate(sp.date) ? sp.date : today;
  const now = nowMinutesIST();
  const [{ onDuty, off }, published, onSlot] = await Promise.all([getDutyTLs(date), getPublished(date), getOnSlot(today, now)]);
  return (
    <>
      <TopBar title="TL Slots" subtitle="Query duty · 10 AM to 7 PM" date={date} dateLabel={longDate(date)}
        hrefFor={(d) => `/slots?date=${d}`} onSlot={onSlot} />
      {/* key resets draft state when the date or the published board changes */}
      <SlotBoard key={`${date}-${published.map((p) => p.personId).join(".")}-${published[0]?.publishedAt ?? ""}`}
        date={date} onDuty={onDuty} off={off} published={published} nowMinute={date === today ? now : null} />
    </>
  );
}
