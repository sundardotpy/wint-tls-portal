"use client";
// Desktop navigation: wordmark, the pill of live modules (minus the ones hidden in Settings > Tabs) and the signed-in
// user menu.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, KeyRound, LogOut, Settings } from "lucide-react";
import { navModules } from "@/modules/registry";
import { cn } from "../ui/cn";
import { NavSegmented } from "../ui/Segmented";
import { Avatar } from "../ui/Avatar";
import { Logo } from "../ui/Logo";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { logout } from "@/app/login/actions";
import { openSettings } from "./settings-events";
import { MODULE_ICON } from "./icons";

/** Desktop navigation: wordmark, a pill of live modules, and the signed-in user. Mobile uses MobileTabBar. */
export function TopNav({ user, avatarUrl, hidden }: { user: string; avatarUrl?: string | null; hidden: string[] }) {
  return (
    <header className="hidden items-center gap-6 px-8 pb-2 pt-5 md:flex">
      <div className="flex items-center gap-2.5">
        <Logo className="h-8 shrink-0" />
        <span className="display text-[24px]">CX TL Portal</span>
      </div>
      <ModulePill hidden={hidden} />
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

/** The module tabs. */
function ModulePill({ hidden }: { hidden: string[] }) {
  const path = usePathname();
  const live = navModules(hidden);
  return (
    <NavSegmented label="Modules" className="mx-auto" size={live.length > 7 ? "sm" : "md"} value={live.find((m) => path.startsWith(m.href))?.key ?? ""}
      items={live.map((m) => { const Icon = MODULE_ICON[m.icon]; return { value: m.key, label: m.label, href: m.href, icon: <Icon className={cn("size-4", live.length > 7 && "hidden xl:block")} /> }; })} />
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
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" title="Account"
        className={cn("cursor-pointer rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-canvas transition-all duration-200 hover:scale-105 hover:ring-brand-600/40 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-brand-600", open && "ring-brand-600/60")}>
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
