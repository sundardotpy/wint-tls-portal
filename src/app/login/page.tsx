// Route /login: the sign-in page.
import { redirect } from "next/navigation";
import { pool } from "@/core/db";
import { getSession } from "@/core/auth";
import { HANDLERS } from "@/modules/issues/types";
import { LoginForm } from "./LoginForm";
import { WintLogo } from "./WintLogo";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getSession()) redirect("/roster");
  const r = await pool.query(`select name from people where (team in ('tl','leadership','manager') and is_active) or name = any($1) order by name`, [HANDLERS]);
  const names = (r.rows as { name: string }[]).map((x) => x.name);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 overflow-x-clip bg-frame p-5">
      <WintLogo />
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-7 shadow-card">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Welcome back</h1>
        <p className="mb-6 mt-1.5 text-[13px] text-ink-2">Pick your name and enter the team key to manage the roster and slots.</p>
        <LoginForm names={names} />
      </div>
    </main>
  );
}
