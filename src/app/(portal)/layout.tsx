import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { requireSession } from "@/core/auth";
import { Sidebar } from "@/core/shell/Sidebar";
import { MobileTabBar } from "@/core/shell/MobileTabBar";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const r = await db.execute(sql`select avatar_url as "avatarUrl" from people where name = ${session.name}`);
  const avatarUrl = (r.rows[0]?.avatarUrl as string | undefined) ?? null;
  return (
    <div className="flex min-h-dvh">
      <Sidebar user={session.name} avatarUrl={avatarUrl} />
      <main className="min-w-0 flex-1 pb-24 md:pb-0">{children}</main>
      <MobileTabBar />
    </div>
  );
}
