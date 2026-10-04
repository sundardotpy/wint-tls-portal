import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { requireSession } from "@/core/auth";
import { TopNav } from "@/core/shell/TopNav";
import { MobileTabBar } from "@/core/shell/MobileTabBar";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const r = await db.execute(sql`select avatar_url as "avatarUrl" from people where name = ${session.name}`);
  const avatarUrl = (r.rows[0]?.avatarUrl as string | undefined) ?? null;
  return (
    <div className="min-h-dvh">
      <TopNav user={session.name} avatarUrl={avatarUrl} />
      <main className="mx-auto min-w-0 max-w-[1440px] pb-28 md:pb-10">{children}</main>
      <MobileTabBar />
    </div>
  );
}
