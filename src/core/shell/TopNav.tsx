"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, KeyRound, LogOut, Settings } from "lucide-react";
import { MODULES } from "@/modules/registry";
import { cn } from "../ui/cn";
import { Avatar } from "../ui/Avatar";
import { Logo } from "../ui/Logo";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { logout } from "@/app/login/actions";
import { openSettings } from "./settings-events";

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
        </div>
        <UserMenu user={user} avatarUrl={avatarUrl} />
      </div>
    </header>
  );
}

/** The avatar opens a small menu: settings, API keys, sign out. */
function UserMenu({ user, avatarUrl }: { user: string; avatarUrl?: string | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const item = "flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left text-[14px] hover:bg-sunken";
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" className="rounded-full">
        <Avatar name={user} src={avatarUrl} size={38} strong className="rounded-full text-[14px]" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[calc(100%+10px)] z-40 w-60 rounded-[20px] border border-line bg-surface p-2 shadow-xl">
          <p className="px-3 pb-2 pt-2.5 text-[15px] font-semibold">{user}</p>
          <div className="border-t border-line pt-1">
            <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("account"); }}><Settings className="size-[18px] text-ink-2" strokeWidth={1.6} />Settings</button>
            <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("prefs"); }}><Bell className="size-[18px] text-ink-2" strokeWidth={1.6} />Notifications</button>
            <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("keys"); }}><KeyRound className="size-[18px] text-ink-2" strokeWidth={1.6} />API keys</button>
            <form action={logout}><button role="menuitem" className={item}><LogOut className="size-[18px] text-ink-2" strokeWidth={1.6} />Logout</button></form>
          </div>
        </div>
      )}
    </div>
  );
}
