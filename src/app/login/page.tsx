import Image from "next/image";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { getSession } from "@/core/auth";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getSession()) redirect("/roster");
  const r = await db.execute(sql`select name from people where team in ('tl','leadership') and is_active order by name`);
  const names = (r.rows as { name: string }[]).map((x) => x.name);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <Image src="/wint-logo-hd.png" alt="Wint Wealth" width={80} height={80} className="size-10 rounded-lg" />
          <div>
            <h1 className="text-lg font-bold">CX TL Portal</h1>
            <p className="text-xs font-medium text-ink-3">Wint Wealth · CX</p>
          </div>
        </div>
        <LoginForm names={names} />
      </div>
    </main>
  );
}
