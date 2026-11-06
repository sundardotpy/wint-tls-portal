// Shell for every signed-in page. Requires a session, then loads the avatar, the user's saved AI keys, today's published
// slots and the hidden-tabs cookie, and mounts the nav bars, settings and the slot notifier.
import { cookies } from "next/headers";
import { pool } from "@/core/db";
import { requireSession } from "@/core/auth";
import { TopNav } from "@/core/shell/TopNav";
import { MobileBrand } from "@/core/shell/MobileBrand";
import { LazySettings } from "@/core/shell/LazySettings";
import { listUserKeys } from "@/core/ai-keys";
import { connectionInfo } from "@/modules/robylon/connection";
import { MobileTabBar } from "@/core/shell/MobileTabBar";
import { SlotNotifier } from "@/core/shell/SlotNotifier";
import { nowMinutesIST, todayIST } from "@/core/dates";
import { HIDDEN_TABS_COOKIE, parseHidden } from "@/modules/registry";
import { getPublished } from "@/modules/slots/queries";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const today = todayIST();
  // Every page and every auto-refresh runs these, so they go out together rather than one after another.
  const [r, keys, robylon, published, jar] = await Promise.all([
    pool.query(`select avatar_url as "avatarUrl" from people where name = $1`, [session.name]),
    listUserKeys(session.name), connectionInfo(session.name), getPublished(today), cookies(),
  ]);
  const avatarUrl = (r.rows[0]?.avatarUrl as string | undefined) ?? null;
  const hidden = parseHidden(jar.get(HIDDEN_TABS_COOKIE)?.value);
  const slots = published.map((s) => ({ name: s.name, avatarUrl: s.avatarUrl, start: s.start, end: s.end }));
  return (
    <div className="min-h-dvh">
      <SlotNotifier slots={slots} now={{ today, minute: nowMinutesIST() }} user={session.name} />
      <TopNav user={session.name} avatarUrl={avatarUrl} hidden={hidden} />
      <LazySettings user={session.name} keys={keys} robylon={robylon} />
      <MobileBrand />
      <main className="mx-auto min-w-0 max-w-[1440px] pb-28 md:pb-10">{children}</main>
      <MobileTabBar hidden={hidden} />
    </div>
  );
}
