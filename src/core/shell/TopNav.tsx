"use client";
// Desktop navigation: wordmark, the gooey pill of live modules (minus the ones hidden in Settings > Tabs) and the signed-in
// user menu.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, KeyRound, LogOut, Settings } from "lucide-react";
import { navModules } from "@/modules/registry";
import { cn } from "../ui/cn";
import GooeyNav from "../ui/GooeyNav";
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

/** The portal's current palette as literal colours, because the goo is drawn in WebGL and cannot read CSS variables. Follows the theme switch. */
function usePalette() {
  const [p, setP] = useState({ theme: "light" as "light" | "dark", pill: "#fbfaf5", ink: "#1b1a17", edge: "#cfcbbb" });
  useEffect(() => {
    const read = () => {
      const root = document.documentElement, css = getComputedStyle(root);
      setP({ theme: root.dataset.theme === "dark" ? "dark" : "light", pill: css.getPropertyValue("--bg-surface").trim() || "#fbfaf5", ink: css.getPropertyValue("--text").trim() || "#1b1a17", edge: css.getPropertyValue("--border-strong").trim() || "#cfcbbb" });
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  }, []);
  return p;
}

// The frame is the portal's sunken pill; the active pill is its surface colour.
const FRAME = { "--gn-frame": "var(--bg-sunken)", "--gn-frame-edge": "transparent", "--gn-frame-highlight": "transparent", "--gn-frame-shadow": "none", "--gn-ink": "var(--text)", "--gn-muted": "var(--text-2)" } as React.CSSProperties;

/** The module tabs. The pill breaks into goo and flows to the tab you pick, starting at the click rather than when the page arrives. */
function ModulePill({ hidden }: { hidden: string[] }) {
  const path = usePathname();
  const router = useRouter();
  const live = navModules(hidden);
  const [target, setTarget] = useState<number | null>(null); // the tab just clicked, until the route catches up
  const palette = usePalette();
  useEffect(() => { setTarget(null); }, [path]);
  const here = live.findIndex((m) => path.startsWith(m.href));
  return (
    <GooeyNav
      aria-label="Modules" className="mx-auto" style={FRAME} theme={palette.theme} color={palette.pill} outlineColor={palette.edge} activeTextColor={palette.ink}
      size={live.length > 7 ? "sm" : "md"} frame particleCount={10} spread={36} animationTime={600} timeVariance={300} gooeyness={0.45} wobble={0.5} hoverEffect
      activeIndex={target ?? Math.max(0, here)}
      items={live.map((m) => { const Icon = MODULE_ICON[m.icon]; return { label: m.label, href: m.href, icon: <Icon /> }; })}
      onChange={(i, item) => { setTarget(i); router.push(item.href!); }}
    />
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
