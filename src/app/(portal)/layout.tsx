import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { requireSession } from "@/core/auth";
import { TopNav } from "@/core/shell/TopNav";
import { MobileBrand } from "@/core/shell/MobileBrand";
import { LazySettings } from "@/core/shell/LazySettings";
import { listUserKeys } from "@/core/ai-keys";
import { MobileTabBar } from "@/core/shell/MobileTabBar";
import { SlotNotifier } from "@/core/shell/SlotNotifier";
import { nowMinutesIST, todayIST } from "@/core/dates";
import { getPublished } from "@/modules/slots/queries";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const r = await db.execute(sql`select avatar_url as "avatarUrl" from people where name = ${session.name}`);
  const avatarUrl = (r.rows[0]?.avatarUrl as string | undefined) ?? null;
  const keys = await listUserKeys(session.name);
  const today = todayIST();
  const slots = (await getPublished(today)).map((s) => ({ name: s.name, avatarUrl: s.avatarUrl, start: s.start, end: s.end }));
  return (
    <div className="min-h-dvh">
      <SlotNotifier slots={slots} now={{ today, minute: nowMinutesIST() }} user={session.name} />
      <TopNav user={session.name} avatarUrl={avatarUrl} />
      <LazySettings user={session.name} keys={keys} />
      <MobileBrand />
      <main className="mx-auto min-w-0 max-w-[1440px] pb-28 md:pb-10">{children}</main>
      <MobileTabBar />
    </div>
  );
}
