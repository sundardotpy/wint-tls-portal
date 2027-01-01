// Shell for every signed-in page. Requires a session, then loads the avatar, the user's saved AI keys, today's published
// slots and the hidden-tabs cookie, and mounts the nav bars, settings and the slot notifier.
import { cookies } from "next/headers";
import { pool } from "@/core/db";
import { requireSession } from "@/core/auth";
import { getControls } from "@/core/config";
import { SideNav } from "@/core/shell/SideNav";
import { MobileBrand } from "@/core/shell/MobileBrand";
import { LazySettings } from "@/core/shell/LazySettings";
import { MobileTabBar } from "@/core/shell/MobileTabBar";
import { SlotNotifier } from "@/core/shell/SlotNotifier";
import { nowMinutesIST, todayIST } from "@/core/dates";
import { HIDDEN_TABS_COOKIE, parseHidden, SIDEBAR_COOKIE } from "@/modules/registry";
import { getPublished } from "@/modules/slots/queries";
import { openSuggestions } from "@/modules/roster/sheet/people-check";
import { ChangeToast } from "@/modules/people/components/ChangeToast";
import { NewYear } from "@/modules/new-year/NewYear";
import { inNewYear } from "@/modules/new-year/window";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const today = todayIST();
  const newYear = inNewYear(today);
  const newYearLogo = newYear || process.env.NODE_ENV !== "production"; // always in development, to try it
  // Every page and every auto-refresh runs these, so they go out together rather than one after another.
  const [r, published, jar, c, changes] = await Promise.all([
    pool.query(`select avatar_url as "avatarUrl" from people where name = $1`, [session.name]),
    getPublished(today), cookies(), getControls(), openSuggestions(),
  ]);
  const avatarUrl = (r.rows[0]?.avatarUrl as string | undefined) ?? null;
  const hidden = [...parseHidden(jar.get(HIDDEN_TABS_COOKIE)?.value), ...c.HIDDEN_TABS]; // their own choice, and what an admin hid for everyone
  const slots = published.map((s) => ({ name: s.name, avatarUrl: s.avatarUrl, start: s.start, end: s.end }));
  return (
    <div className="min-h-dvh md:overflow-x-clip md:bg-frame">
      <SlotNotifier slots={slots} now={{ today, minute: nowMinutesIST() }} user={session.name} lead={c.SLOT_NOTIFY_MINUTES} />
      <SideNav user={session.name} avatarUrl={avatarUrl} hidden={hidden} savedState={jar.get(SIDEBAR_COOKIE)?.value} newYear={newYearLogo} />
      <LazySettings user={session.name} adminHidden={c.HIDDEN_TABS} lead={c.SLOT_NOTIFY_MINUTES} />
      <MobileBrand newYear={newYearLogo} />
      <main className="min-w-0 bg-canvas pb-28 md:ml-[240px] md:peer-data-collapsed:ml-14 md:min-h-dvh md:py-2 md:pr-2" data-panel>{children}</main>
      {/* The page is one rounded panel in a grey frame. The page still scrolls as a whole: this outline sits over it, and its
          shadow paints the frame, so content slides under the edge. The shadow only just reaches past the window: a bigger one is
          slow to draw. Both data-panel elements lie over the nav and slide when it folds (SideNav). */}
      <div aria-hidden data-panel className="pointer-events-none fixed inset-y-2 right-2 left-[240px] peer-data-collapsed:left-14 z-[25] hidden rounded-[12px] border border-line shadow-[0_0_0_20px_var(--bg-frame)] [clip-path:inset(-20px_-20px_-20px_0)] md:block" />
      <MobileTabBar hidden={hidden} />
      {changes && <ChangeToast id={changes.id} names={changes.items.map((x) => x.name)} />}
      <NewYear due={newYear} />
    </div>
  );
}
