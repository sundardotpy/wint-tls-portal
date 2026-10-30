// Route /login: the sign-in page.
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/core/db";
import { getSession } from "@/core/auth";
import { Logo } from "@/core/ui/Logo";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getSession()) redirect("/roster");
  const r = await db.execute(sql`select name from people where team in ('tl','leadership','manager') and is_active order by name`);
  const names = (r.rows as { name: string }[]).map((x) => x.name);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas p-5">
      <div className="w-full max-w-sm">
        <Logo className="mb-6 h-11" />
        <h1 className="display text-[56px] leading-[0.95]">Welcome back</h1>
        <p className="mb-8 mt-3 text-sm text-ink-2">Pick your name and enter the team key to manage the roster and slots.</p>
        <LoginForm names={names} />
      </div>
    </main>
  );
}
