"use client";
// The settings dialog: Account, Preferences (slot alerts), Tabs (hide nav items) and Wint auth code (kept in this browser, for Actions).

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { Bell, PanelTop, ShieldCheck, SlidersHorizontal, UserRound, X } from "lucide-react";
import { HIDDEN_TABS_COOKIE, MODULES, parseHidden } from "@/modules/registry";
import { MODULE_ICON } from "./icons";
import { CredsForm, useCreds } from "@/modules/wint-actions/creds";
import { cn } from "../ui/cn";
import { logout } from "@/app/login/actions";
import { useNotify } from "./SlotNotifier";
import { OPEN_SETTINGS, type Section } from "./settings-events";

const NAV: { id: Section; label: string; icon: typeof UserRound; group: string }[] = [
  { id: "account", label: "Manage Account", icon: UserRound, group: "Account" },
  { id: "prefs", label: "Preferences", icon: SlidersHorizontal, group: "Workflow" },
  { id: "tabs", label: "Tabs", icon: PanelTop, group: "Workflow" },
  { id: "wint", label: "Wint auth code", icon: ShieldCheck, group: "Connections" },
];

/** Settings in a dialog. Opened from the avatar menu, or from anywhere with openSettings(). */
export function SettingsDialog({ user, initial }: { user: string; initial?: Section }) {
  const [open, setOpen] = useState(Boolean(initial));
  const [section, setSection] = useState<Section>(initial ?? "account");
  const notify = useNotify();
  const router = useRouter();
  const wint = useCreds(user);
  const [hidden, setHidden] = useState<string[]>(() => parseHidden(document.cookie.split("; ").find((c) => c.startsWith(HIDDEN_TABS_COOKIE + "="))?.slice(HIDDEN_TABS_COOKIE.length + 1)));
  const toggleTab = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    setHidden(next);
    document.cookie = `${HIDDEN_TABS_COOKIE}=${next.join(",")}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
    router.refresh(); // the server draws the nav from this cookie
  };

  useEffect(() => {
    const on = (e: Event) => {
      setSection((e as CustomEvent<Section>).detail ?? "account"); setOpen(true);
    };
    window.addEventListener(OPEN_SETTINGS, on);
    return () => window.removeEventListener(OPEN_SETTINGS, on);
  }, []);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed inset-0 z-50 flex overflow-hidden border-line bg-canvas shadow-2xl outline-none md:inset-auto md:left-1/2 md:top-1/2 md:h-[min(640px,92dvh)] md:w-[min(960px,94vw)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[32px] md:border">
          <aside className="hidden w-[250px] shrink-0 flex-col gap-6 border-r border-line p-6 md:flex">
            <Dialog.Title className="display text-[30px]">Settings</Dialog.Title>
            {["Account", "Workflow", "Connections"].map((g) => (
              <div key={g} className="flex flex-col gap-1">
                <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">{g}</p>
                {NAV.filter((n) => n.group === g).map((n) => (
                  <button key={n.id} type="button" onClick={() => setSection(n.id)} aria-current={section === n.id ? "page" : undefined}
                    className={cn("flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left text-[14px] transition-colors", section === n.id ? "bg-sunken font-semibold" : "text-ink-2 hover:bg-sunken")}>
                    <n.icon className="size-[18px]" strokeWidth={1.6} />{n.label}
                  </button>
                ))}
              </div>
            ))}
          </aside>

          <section className="relative flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-5 pb-[max(env(safe-area-inset-bottom),20px)] md:gap-5 md:p-8">
            <Dialog.Close aria-label="Close" className="absolute right-4 top-4 flex size-10 md:right-5 md:top-5 md:size-9 items-center justify-center rounded-full bg-sunken text-ink-2 hover:text-ink"><X className="size-4" /></Dialog.Close>
            <p className="display pr-12 text-[30px] md:hidden">Settings</p>
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:hidden">
              {NAV.map((n) => <button key={n.id} type="button" onClick={() => setSection(n.id)} className={cn("shrink-0 rounded-full px-3.5 py-2 text-[13px]", section === n.id ? "bg-ink text-surface" : "border border-line text-ink-2")}>{n.label}</button>)}
            </div>

            {section === "account" && (
              <>
                <header><h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Account / </span>Manage Account</h2><p className="mt-1 text-[13px] text-ink-2">Who you are signed in as.</p></header>
                <div className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-4 md:rounded-[22px] md:p-5">
                  <span className="flex size-14 items-center justify-center rounded-full bg-ink text-[18px] font-semibold text-surface">{user.slice(0, 1).toUpperCase()}</span>
                  <p className="text-[18px] font-semibold">{user}</p>
                </div>
                <div className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-4 md:rounded-[22px] md:p-5">
                  <div className="mr-auto"><p className="font-semibold">Sessions</p><p className="text-[13px] text-ink-2">Sign out of this browser.</p></div>
                  <form action={logout}><button className="rounded-[12px] border border-line px-4 py-2 text-[13px] font-medium hover:bg-sunken">Sign out</button></form>
                </div>
              </>
            )}

            {section === "prefs" && (
              <>
                <header className="md:pr-12"><h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Workflow / </span>Preferences</h2><p className="mt-1 text-[13px] text-ink-2">How the portal reminds you. Saved in this browser.</p></header>
                <div className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-4 md:rounded-[22px] md:p-5">
                  <span className="flex size-10 items-center justify-center rounded-[12px] bg-sunken"><Bell className="size-[18px]" strokeWidth={1.6} /></span>
                  <div className="mr-auto min-w-0">
                    <p className="font-semibold">Query slot alerts</p>
                    <p className="text-[13px] text-ink-2">
                      {notify.state === "unsupported" ? "This browser does not support notifications." : notify.state === "blocked" ? "Notifications are blocked. Allow them for this site in your browser settings, then come back." : "A browser notification 2 minutes before a query slot starts. Works while the portal is open in a tab."}
                    </p>
                  </div>
                  <button type="button" role="switch" aria-checked={notify.state === "on"} aria-label="Query slot alerts" onClick={notify.toggle} disabled={notify.state === "unsupported" || notify.state === "blocked"}
                    className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40", notify.state === "on" ? "bg-brand-600" : "bg-line")}>
                    <span className={cn("absolute left-0.5 top-0.5 size-6 rounded-full bg-surface shadow transition-transform", notify.state === "on" ? "translate-x-5" : "translate-x-0")} />
                  </button>
                </div>
              </>
            )}

            {section === "tabs" && (
              <>
                <header className="md:pr-12"><h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Workflow / </span>Tabs</h2><p className="mt-1 text-[13px] text-ink-2">Choose what shows in the nav and the mobile bar. Roster and TL Slots always stay on, and everything comes back when you sign out.</p></header>
                <div className="rounded-[20px] border border-line bg-surface px-4 md:rounded-[22px] md:px-5">
                  {MODULES.filter((m) => m.enabled && !m.pinned).map((m, i) => {
                    const Icon = MODULE_ICON[m.icon];
                    const on = !hidden.includes(m.key);
                    return (
                      <div key={m.key} className={cn("flex items-center gap-4 py-3.5", i > 0 && "border-t border-line")}>
                        <Icon className="size-[20px] shrink-0 text-ink-2" />
                        <p className="mr-auto min-w-0 truncate font-medium">{m.label}</p>
                        <button type="button" role="switch" aria-checked={on} aria-label={`Show ${m.label}`} onClick={() => toggleTab(m.key)}
                          className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", on ? "bg-brand-600" : "bg-line")}>
                          <span className={cn("absolute left-0.5 top-0.5 size-6 rounded-full bg-surface shadow transition-transform", on ? "translate-x-5" : "translate-x-0")} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {section === "wint" && (
              <>
                <header className="md:pr-12">
                  <h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Connections / </span>Wint auth code</h2>
                  <p className="mt-1 text-[13px] text-ink-2">Used by Actions. Saved in this browser only.</p>
                </header>
                <CredsForm {...wint} />
              </>
            )}
          </section>
          <Dialog.Description className="sr-only">Account and portal settings</Dialog.Description>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
