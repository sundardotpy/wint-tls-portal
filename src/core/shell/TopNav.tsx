"use client";
// Desktop navigation: wordmark, the pill of live modules (minus the ones hidden in Settings > Tabs) and the signed-in
// user menu.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, KeyRound, LogOut, Settings } from "lucide-react";
import { navModules } from "@/modules/registry";
import { cn } from "../ui/cn";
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

/** The module tabs. One white pill slides to the tab you pick, moving as soon as you click rather than when the page arrives. */
function ModulePill({ hidden }: { hidden: string[] }) {
  const path = usePathname();
  const live = navModules(hidden);
  const current = live.find((m) => path.startsWith(m.href))?.key ?? null;
  const [target, setTarget] = useState<string | null>(null); // the tab just clicked, until the route catches up
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  const [ready, setReady] = useState(false); // no slide on first paint
  const wrap = useRef<HTMLElement>(null);
  const shown = target ?? current;

  useEffect(() => { setTarget(null); }, [path]);
  useEffect(() => {
    const measure = () => {
      const el = shown ? wrap.current?.querySelector<HTMLElement>(`[data-key="${shown}"]`) : null;
      setBox(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
    };
    measure();
    const t = setTimeout(() => setReady(true), 50);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); };
  }, [shown]);

  return (
    <nav ref={wrap} aria-label="Modules" className="relative mx-auto flex gap-1 rounded-full bg-sunken p-1">
      {box && (
        <span aria-hidden className={cn("absolute inset-y-1 left-0 rounded-full bg-surface shadow-[0_2px_8px_rgba(27,26,23,0.10)]", ready && "transition-[transform,width] duration-300 ease-[cubic-bezier(0.3,1.2,0.4,1)] motion-reduce:transition-none")}
          style={{ width: box.w, transform: `translateX(${box.x}px)` }} />
      )}
      {live.map((m) => {
        const Icon = MODULE_ICON[m.icon];
        const on = m.key === shown;
        return (
          <Link key={m.key} href={m.href} data-key={m.key} aria-current={m.key === current ? "page" : undefined} onClick={() => setTarget(m.key)}
            className={cn("group relative z-10 flex items-center gap-2 rounded-full px-4 py-1.5 text-sm transition-colors duration-200 active:scale-[0.97]", on ? "font-semibold text-ink" : "font-medium text-ink-2 hover:text-ink")}>
            <Icon className={cn("size-[18px] transition-all duration-200 group-hover:scale-110", on ? "text-ink" : "text-ink-3 group-hover:text-ink")} />
            {m.label}
          </Link>
        );
      })}
    </nav>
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
