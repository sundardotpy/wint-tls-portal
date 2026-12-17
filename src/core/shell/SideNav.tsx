"use client";
// The left nav: a Slack-style sidebar. The workspace sits at the top, a quick search below it, the modules in
// sections down the middle and the signed-in user at the bottom. Phones keep the tab bar instead.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { MODULE_GROUPS, navModules, type PortalModule } from "@/modules/registry";
import { cn } from "../ui/cn";
import { MODULE_ICON } from "./icons";
import { Logo } from "../ui/Logo";
import { UserMenu } from "./UserMenu";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { openSettings } from "./settings-events";
import { LogoJump, type LogoFlight } from "./LogoJump";

const WIDTH = 260;

/** The left nav for a laptop. Mobile uses MobileTabBar. */
export function SideNav({ user, avatarUrl, hidden }: { user: string; avatarUrl?: string | null; hidden: string[] }) {
  const path = usePathname();
  const live = useMemo(() => navModules(hidden), [hidden]);
  const [query, setQuery] = useState("");
  const [flight, setFlight] = useState<LogoFlight | null>(null);
  const [flying, setFlying] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLSpanElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  const startFlight = useCallback(() => {
    if (flying) return;
    const logo = logoRef.current?.getBoundingClientRect();
    const user = userRef.current?.getBoundingClientRect();
    if (!logo || !user || logo.width === 0 || user.width === 0) return;
    setFlight({
      startX: logo.left + logo.width / 2,
      startY: logo.top + logo.height / 2,
      landX: Math.min(user.right - 30, user.left + 96),
      landY: user.top - 38,
    });
    setFlying(true);
  }, [flying]);

  const finishFlight = useCallback(() => {
    setFlight(null);
    setFlying(false);
  }, []);

  useEffect(() => {
    window.addEventListener("wtl:theme-logo-jump", startFlight);
    return () => window.removeEventListener("wtl:theme-logo-jump", startFlight);
  }, [startFlight]);

  // Cmd/Ctrl-K focuses the quick search, the way the Slack switcher does.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const q = query.trim().toLowerCase();
  const matches = q ? live.filter((m) => m.label.toLowerCase().includes(q)) : [];

  return (
    <nav aria-label="Modules" style={{ width: WIDTH }}
      className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-line bg-sunken md:flex">
      <WorkspaceMenu logoRef={logoRef} logoHidden={flying} />

      <div className="px-3 pb-1">
        <label className="flex items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-ink-3 transition-colors focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
          <Search className="size-[15px] shrink-0" strokeWidth={1.8} />
          <input
            ref={search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) { e.preventDefault(); location.href = matches[0].href; } }}
            placeholder="Search"
            aria-label="Search modules"
            className="w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
          />
          {query ? (
            <button type="button" onClick={() => { setQuery(""); search.current?.focus(); }} aria-label="Clear search" className="text-ink-3 hover:text-ink">
              <X className="size-[14px]" strokeWidth={2} />
            </button>
          ) : (
            <kbd className="hidden rounded border border-line bg-sunken px-1.5 py-0.5 text-[10px] font-semibold text-ink-3 lg:inline">⌘K</kbd>
          )}
        </label>
      </div>

      <div className="flex-1 overflow-y-auto pb-3">
        {q ? (
          <Section title={matches.length ? "Results" : "No matches"}>
            {matches.map((m) => <NavRow key={m.key} module={m} active={path.startsWith(m.href)} />)}
            {!matches.length && <p className="px-3 py-2 text-[13px] text-ink-3">Nothing matches “{query.trim()}”.</p>}
          </Section>
        ) : (
          MODULE_GROUPS.map((g) => {
            const rows = live.filter((m) => m.group === g.key);
            if (!rows.length) return null;
            return (
              <Section key={g.key} title={g.title}>
                {rows.map((m) => <NavRow key={m.key} module={m} active={path.startsWith(m.href)} />)}
              </Section>
            );
          })
        )}
      </div>

      <div className="border-t border-line p-3">
        <div ref={userRef} className="flex items-center gap-2.5 rounded-[12px] px-1 py-1">
          <UserMenu user={user} avatarUrl={avatarUrl} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-tight">{user}</p>
            <p className="truncate text-[11px] text-ink-3">CX Team Lead</p>
          </div>
          <NotifyButton className="flex size-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-ink/5 hover:text-ink" />
          <ThemeToggle bare />
        </div>
      </div>

      <LogoJump flight={flight} onDone={finishFlight} />
    </nav>
  );
}

/** A titled group of nav rows, the way Slack names a channel list. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="pt-3">
      <h2 className="px-4 pb-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-3">{title}</h2>
      <div className="space-y-0.5 px-2">{children}</div>
    </section>
  );
}

/** One module in the nav. The page you are on is tinted, with a brand bar down its edge. */
function NavRow({ module, active }: { module: PortalModule; active: boolean }) {
  const Icon = MODULE_ICON[module.icon];
  return (
    <Link href={module.href} aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex items-center gap-2.5 rounded-[10px] px-2.5 py-[7px] text-[14px] transition-colors duration-150",
        active ? "bg-brand-50 font-semibold text-ink" : "font-medium text-ink-2 hover:bg-ink/5 hover:text-ink",
      )}>
      {active && <span aria-hidden className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-600" />}
      <Icon className={cn("size-[17px] shrink-0", active ? "text-brand-600" : "text-ink-3 group-hover:text-ink-2")} strokeWidth={1.8} />
      <span className="truncate">{module.label}</span>
      {module.badge && (
        <span className="ml-auto rounded-full bg-brand-600 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-on-brand">{module.badge}</span>
      )}
    </Link>
  );
}

/** The workspace row at the top: the mark, the name and the workspace menu. */
function WorkspaceMenu({ logoRef, logoHidden }: { logoRef: RefObject<HTMLSpanElement | null>; logoHidden: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const item = "flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-[14px] text-ink-2 hover:bg-ink/5 hover:text-ink";
  return (
    <div ref={ref} className="relative border-b border-line px-3 py-3">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-[10px] px-1.5 py-1.5 text-left transition-colors hover:bg-ink/5">
        <span ref={logoRef} className="flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-line bg-surface p-1">
          <Logo className={cn("h-auto max-w-full object-contain", logoHidden && "opacity-0")} />
        </span>
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-none tracking-tight">CX TL Portal</span>
        <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition-transform duration-200", open && "rotate-180")} strokeWidth={2} />
      </button>
      {open && (
        <div role="menu" className="absolute left-3 right-3 top-[calc(100%-6px)] z-40 rounded-[14px] border border-line bg-surface p-1.5 shadow-xl">
          <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("account"); }}>Workspace settings</button>
          <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("tabs"); }}>Manage modules</button>
          <button role="menuitem" className={item} onClick={() => { setOpen(false); openSettings("prefs"); }}>Notifications</button>
        </div>
      )}
    </div>
  );
}
