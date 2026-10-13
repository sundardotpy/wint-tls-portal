// Shell for every signed-in page. Requires a session, then loads the avatar, the user's saved AI keys, today's published
// slots and the hidden-tabs cookie, and mounts the nav bars, settings and the slot and case notifiers.
import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { requireSession } from "@/core/auth";
import { TopNav } from "@/core/shell/TopNav";
import { MobileBrand } from "@/core/shell/MobileBrand";
import { LazySettings } from "@/core/shell/LazySettings";
import { listUserKeys } from "@/core/ai-keys";
import { connectionInfo } from "@/modules/robylon/connection";
import { MobileTabBar } from "@/core/shell/MobileTabBar";
import { SlotNotifier } from "@/core/shell/SlotNotifier";
import { CaseNotifier } from "@/modules/cases/components/CaseNotifier";
import { nowMinutesIST, todayIST } from "@/core/dates";
import { HIDDEN_TABS_COOKIE, parseHidden } from "@/modules/registry";
import { getPublished } from "@/modules/slots/queries";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const r = await db.execute(sql`select avatar_url as "avatarUrl" from people where name = ${session.name}`);
  const avatarUrl = (r.rows[0]?.avatarUrl as string | undefined) ?? null;
  const keys = await listUserKeys(session.name);
  const robylon = await connectionInfo(session.name);
  const hidden = parseHidden((await cookies()).get(HIDDEN_TABS_COOKIE)?.value);
  const today = todayIST();
  const slots = (await getPublished(today)).map((s) => ({ name: s.name, avatarUrl: s.avatarUrl, start: s.start, end: s.end }));
  return (
    <div className="min-h-dvh">
      <SlotNotifier slots={slots} now={{ today, minute: nowMinutesIST() }} user={session.name} />
      <CaseNotifier />
      <TopNav user={session.name} avatarUrl={avatarUrl} hidden={hidden} />
      <LazySettings user={session.name} keys={keys} robylon={robylon} />
      <MobileBrand />
      <main className="mx-auto min-w-0 max-w-[1440px] pb-28 md:pb-10">{children}</main>
      <MobileTabBar hidden={hidden} />
    </div>
  );
}
