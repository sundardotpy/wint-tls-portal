"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { MODULES } from "@/modules/registry";
import { cn } from "../ui/cn";
import { Avatar } from "../ui/Avatar";
import { Logo } from "../ui/Logo";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { logout } from "@/app/login/actions";

/** Desktop navigation: wordmark, a pill of live modules, and the signed-in user. Mobile uses MobileTabBar. */
export function TopNav({ user, avatarUrl }: { user: string; avatarUrl?: string | null }) {
  const path = usePathname();
  const live = MODULES.filter((m) => m.enabled);
  return (
    <header className="hidden items-center gap-6 px-8 pb-2 pt-5 md:flex">
      <div className="flex items-center gap-2.5">
        <Logo className="h-8 shrink-0" />
        <span className="display text-[24px]">CX TL Portal</span>
      </div>
      <nav aria-label="Modules" className="mx-auto flex gap-1 rounded-full bg-sunken p-1">
        {live.map((m) => {
          const active = path.startsWith(m.href);
          return (
            <Link key={m.key} href={m.href} aria-current={active ? "page" : undefined}
              className={cn("rounded-full px-4 py-1.5 text-sm transition-colors",
                active ? "bg-surface font-semibold text-ink shadow-[0_2px_8px_rgba(27,26,23,0.10)]" : "font-medium text-ink-2 hover:text-ink")}>
              {m.label}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1 rounded-full bg-sunken p-1">
          <ThemeToggle bare />
          <NotifyButton />
          <form action={logout}>
            <button title="Sign out" aria-label="Sign out" className="flex size-9 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-surface hover:text-ink"><LogOut className="size-[18px]" strokeWidth={1.6} /></button>
          </form>
        </div>
        <Avatar name={user} src={avatarUrl} size={38} strong className="rounded-full text-[14px]" />
      </div>
    </header>
  );
}
