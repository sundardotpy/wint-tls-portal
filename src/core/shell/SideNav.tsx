"use client";
// The left nav: on the grey frame, beside the page panel. The workspace sits at the top, a quick search below it, the modules in
// sections down the middle and the signed-in user at the bottom. It folds to a rail of icons. Phones keep the tab bar instead.

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDown, PanelLeft, Search, X } from "lucide-react";
import { MODULE_GROUPS, navModules, SIDEBAR_COOKIE, type PortalModule } from "@/modules/registry";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { MODULE_ICON } from "./icons";
import { Hint } from "../ui/Hint";
import { Logo } from "../ui/Logo";
import { UserMenu } from "./UserMenu";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { openSettings } from "./settings-events";
import { NewYearLogo } from "@/modules/new-year/NewYearLogo";
import { LogoJump, type LogoFlight } from "./LogoJump";

const FOLD_BY = 240 - 56; // the open nav and the rail; the portal layout has the same two widths

/** Slides the page and its frame sideways. Only transforms, so the browser lays the page out once per fold and not on every frame. */
function slidePanel(from: number, to: number) {
  if (!window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)").matches) return null;
  return [...document.querySelectorAll("[data-panel]")].map((el) =>
    el.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)", fill: "forwards" }));
}

/** The left nav for a laptop. Mobile uses MobileTabBar. */
export function SideNav({ user, avatarUrl, hidden, savedState, newYear }: { user: string; avatarUrl?: string | null; hidden: string[]; savedState?: string; newYear?: boolean }) {
  const path = usePathname();
  const router = useRouter();
  // The row lights up on the click, not when the page arrives.
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => setTarget(null), [path]);
  const isOn = (m: PortalModule) => (target ? target === m.href : path.startsWith(m.href));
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

  const [collapsed, setCollapsed] = useState(savedState === "collapsed");
  // The space the page leaves for the nav. It follows `collapsed`, but on opening only once the page has slid aside.
  const [narrow, setNarrow] = useState(collapsed);
  const sliding = useRef<Animation[] | null>(null);
  const fold = useCallback((next: boolean) => {
    sliding.current?.forEach((a) => a.cancel());
    flushSync(() => { setCollapsed(next); setNarrow(true); });
    const run = sliding.current = next ? slidePanel(FOLD_BY, 0) : slidePanel(0, FOLD_BY);
    const settle = () => { flushSync(() => setNarrow(next)); run?.forEach((a) => a.cancel()); };
    if (run) Promise.all(run.map((a) => a.finished)).then(settle, () => {}); // rejected: another fold took over
    else settle();
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, []);
  // Until someone chooses, a narrow window starts with the rail.
  useEffect(() => { if (!savedState && window.innerWidth <= 1100) { setCollapsed(true); setNarrow(true); } }, [savedState]);
  // The rail has no search box, so searching opens the nav first.
  const openSearch = useCallback(() => {
    fold(false);
    search.current?.focus();
  }, [fold]);

  // Cmd/Ctrl-K focuses the quick search, the way the Slack switcher does. Cmd/Ctrl-Shift-S folds and unfolds the nav.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (collapsed) openSearch(); else search.current?.focus();
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.code === "KeyS") {
        e.preventDefault();
        fold(!collapsed);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [collapsed, fold, openSearch]);

  const q = query.trim().toLowerCase();
  const matches = q ? live.filter((m) => m.label.toLowerCase().includes(q)) : [];

  return (
    <nav aria-label="Modules" data-collapsed={narrow || undefined}
      className={cn("peer fixed inset-y-0 left-0 hidden flex-col bg-frame md:flex", collapsed ? "w-14" : "w-[240px]")}>
      <div className={cn("flex h-[52px] shrink-0 items-center gap-1 px-2", collapsed && "justify-center")}>
        {!collapsed && <WorkspaceMenu logoRef={logoRef} logoHidden={flying} newYear={newYear} />}
        {/* On the rail this is the logo, which turns into the open button on hover or keyboard focus. */}
        <Hint side="right" text={<>{collapsed ? "Open sidebar" : "Close sidebar"} <span className="ml-1 opacity-70">⇧⌘S</span></>}>
          <Button type="button" variant="quiet" size="icon-sm" className="group/fold shrink-0" aria-label={collapsed ? "Open sidebar" : "Close sidebar"} aria-expanded={!collapsed} onClick={() => fold(!collapsed)}>
            {collapsed && <LogoTile ref={logoRef} hidden={flying} className="group-hover/fold:hidden group-focus-visible/fold:hidden" />}
            <PanelLeft className={cn("size-4", collapsed && "hidden group-hover/fold:block group-focus-visible/fold:block")} strokeWidth={1.8} />
          </Button>
        </Hint>
      </div>

      {collapsed ? (
        <div className="flex justify-center pb-1">
          <Hint side="right" text={<>Search <span className="ml-1 opacity-70">⌘K</span></>}>
            <Button type="button" variant="quiet" size="icon-sm" aria-label="Search modules" onClick={openSearch}><Search className="size-4" strokeWidth={1.8} /></Button>
          </Hint>
        </div>
      ) : (
      <div className="px-2 pb-1">
        <InputGroup className="h-8 bg-card shadow-none dark:bg-card">
          <InputGroupAddon><Search className="size-[15px]" strokeWidth={1.8} /></InputGroupAddon>
          <InputGroupInput ref={search} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search modules" className="min-h-0 md:text-[13px]"
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
              if (e.key === "Enter" && matches[0]) { e.preventDefault(); setQuery(""); setTarget(matches[0].href); router.push(matches[0].href); }
            }} />
          <InputGroupAddon align="inline-end">
            {query
              ? <InputGroupButton variant="quiet" size="icon-xs" aria-label="Clear search" onClick={() => { setQuery(""); search.current?.focus(); }}><X /></InputGroupButton>
              : <Kbd>⌘K</Kbd>}
          </InputGroupAddon>
        </InputGroup>
      </div>
      )}

      <div className="flex-1 overflow-x-hidden overflow-y-auto pb-3">
        {q && !collapsed ? (
          <Section title={matches.length ? "Results" : "No matches"}>
            {matches.map((m) => <NavRow key={m.key} module={m} active={isOn(m)} onPick={() => setTarget(m.href)} />)}
            {!matches.length && <p className="px-3 py-2 text-[13px] text-ink-3">Nothing matches “{query.trim()}”.</p>}
          </Section>
        ) : (
          MODULE_GROUPS.map((g) => {
            const rows = live.filter((m) => m.group === g.key);
            if (!rows.length) return null;
            return (
              <Section key={g.key} title={g.title} collapsed={collapsed}>
                {rows.map((m) => <NavRow key={m.key} module={m} collapsed={collapsed} active={isOn(m)} onPick={() => setTarget(m.href)} />)}
              </Section>
            );
          })
        )}
      </div>

      <div className="p-2">
        <div ref={userRef} className={cn("flex items-center rounded-lg py-1", collapsed ? "flex-col-reverse gap-1.5" : "gap-2.5 px-1")}>
          <UserMenu user={user} avatarUrl={avatarUrl} />
          <div className={collapsed ? "hidden" : "min-w-0 flex-1"}>
            <p className="truncate text-[13px] font-semibold leading-tight">{user}</p>
            <p className="truncate text-[11px] text-ink-3">CX Team Lead</p>
          </div>
          <NotifyButton bare />
          <ThemeToggle bare />
        </div>
      </div>

      <LogoJump flight={flight} onDone={finishFlight} />
    </nav>
  );
}

/** A titled group of nav rows, the way Slack names a channel list. On the rail the title is a thin line. */
function Section({ title, collapsed, children }: { title: string; collapsed?: boolean; children: React.ReactNode }) {
  return (
    <section className="pt-3">
      <h2 className={collapsed ? "mx-4 mb-3 h-px overflow-hidden bg-line text-[0px]" : "px-4 pb-1.5 text-xs font-medium text-ink-3"}>{title}</h2>
      <div className={collapsed ? "space-y-0.5 px-2.5" : "space-y-px px-2"}>{children}</div>
    </section>
  );
}

/** One module in the nav. The page you are on is grey. On the rail it is an icon that names itself in a tooltip. */
function NavRow({ module, active, collapsed, onPick }: { module: PortalModule; active: boolean; collapsed?: boolean; onPick: () => void }) {
  const Icon = MODULE_ICON[module.icon];
  return (
    <Hint side="right" text={collapsed ? module.label : undefined}>
    <Link href={module.href} aria-current={active ? "page" : undefined} onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey) onPick(); }}
      className={cn(
        "group relative flex items-center rounded-md text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        collapsed ? "h-9 justify-center" : "h-8 gap-2.5 px-3",
        active ? "bg-ink/[0.065] text-ink dark:bg-ink/[0.12]" : "text-ink-2 hover:bg-ink/[0.035] hover:text-ink dark:hover:bg-ink/[0.07]",
      )}>
      <Icon className={"size-4 shrink-0"} strokeWidth={1.8} />
      <span className={collapsed ? "sr-only" : "truncate"}>{module.label}</span>
      {module.badge && !collapsed && (
        <Badge className="bg-brand-50 px-1.5 text-brand-700">{module.badge}</Badge>
      )}
      {!collapsed && <Waiting />}
    </Link>
    </Hint>
  );
}

/** A spinner at the end of the row, only when the page takes longer than a moment. It always has its place, so nothing moves. */
function Waiting() {
  const { pending } = useLinkStatus();
  return <Spinner aria-hidden={!pending} className={cn("ml-auto size-3.5 shrink-0 text-ink-3 opacity-0", pending && "opacity-100 transition-opacity delay-300")} />;
}

/** The mark on its white tile. Hidden while the logo is off on its walk (LogoJump). */
function LogoTile({ ref, hidden, className }: { ref: RefObject<HTMLSpanElement | null>; hidden: boolean; className?: string }) {
  return (
    <span ref={ref} className={cn("flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-white p-0.5 shadow-card", className)}>
      <Logo className={cn("h-auto max-w-full object-contain", hidden && "opacity-0")} />
    </span>
  );
}

/** The workspace row at the top: the mark, the name and the workspace menu. */
function WorkspaceMenu({ logoRef, logoHidden, newYear }: { logoRef: RefObject<HTMLSpanElement | null>; logoHidden: boolean; newYear?: boolean }) {
  return (
    <div className="relative min-w-0 flex-1">
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger className="group flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors hover:bg-ink/5 focus-visible:outline-2 focus-visible:outline-ring">
          <LogoTile ref={logoRef} hidden={logoHidden} />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold leading-none tracking-[-0.01em]">CX TL Portal</span>
          <ChevronDown className="size-4 shrink-0 text-ink-3 transition-transform duration-200 group-data-[state=open]:rotate-180" strokeWidth={2} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width)">
          <DropdownMenuItem onSelect={() => openSettings("account")}>Workspace settings</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openSettings("tabs")}>Manage modules</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openSettings("prefs")}>Notifications</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {newYear && <NewYearLogo className="left-1.5 top-1.5 size-6" />}
    </div>
  );
}
