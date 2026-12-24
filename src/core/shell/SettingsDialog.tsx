"use client";
// The settings dialog: Account, Preferences (slot alerts), Tabs (hide nav items) and Wint auth code (kept in this browser, for Actions).

import { Card } from "@/components/ui/card";
import { Segmented } from "@/core/ui/Segmented";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { useRouter } from "next/navigation";
import { Bell, PanelTop, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";
import { HIDDEN_TABS_COOKIE, MODULES, parseHidden } from "@/modules/registry";
import { MODULE_ICON } from "./icons";
import { CredsForm, useCreds } from "@/modules/wint-actions/creds";
import { cn } from "cn";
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
    <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 gap-0 overflow-hidden rounded-none bg-background p-0 sm:max-w-none md:top-1/2 md:left-1/2 md:h-[min(640px,92dvh)] md:w-[min(960px,94vw)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[32px]">
          <aside className="hidden w-[250px] shrink-0 flex-col gap-6 border-r border-line p-6 md:flex">
            <DialogTitle className="display text-[30px]">Settings</DialogTitle>
            {["Account", "Workflow", "Connections"].map((g) => (
              <div key={g} className="flex flex-col gap-1">
                <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-3">{g}</p>
                {NAV.filter((n) => n.group === g).map((n) => (
                  <Button key={n.id} type="button" variant="quiet" onClick={() => setSection(n.id)} aria-current={section === n.id ? "page" : undefined} className={cn("justify-start gap-3 px-3 font-normal", section === n.id && "bg-sunken font-semibold text-ink")}>
                    <n.icon className="size-[18px]" strokeWidth={1.6} />{n.label}
                  </Button>
                ))}
              </div>
            ))}
          </aside>

          <section className="relative flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-5 pb-[max(env(safe-area-inset-bottom),20px)] md:gap-5 md:p-8">
            <p className="display pr-12 text-[30px] md:hidden">Settings</p>
            <Segmented label="Settings" className="shrink-0 md:hidden" value={section} onChange={(v) => setSection(v as Section)} items={NAV.map((n) => ({ value: n.id, label: n.label }))} />

            {section === "account" && (
              <>
                <header><h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Account / </span>Manage Account</h2><p className="mt-1 text-[13px] text-ink-2">Who you are signed in as.</p></header>
                <Card className="flex-row items-center p-4 md:p-5">
                  <span className="flex size-14 items-center justify-center rounded-full bg-ink text-[18px] font-semibold text-surface">{user.slice(0, 1).toUpperCase()}</span>
                  <p className="text-[18px] font-semibold">{user}</p>
                </Card>
                <Card className="flex-row items-center p-4 md:p-5">
                  <div className="mr-auto"><p className="font-semibold">Sessions</p><p className="text-[13px] text-ink-2">Sign out of this browser.</p></div>
                  <form action={logout}><Button variant="outline">Sign out</Button></form>
                </Card>
              </>
            )}

            {section === "prefs" && (
              <>
                <header className="md:pr-12"><h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Workflow / </span>Preferences</h2><p className="mt-1 text-[13px] text-ink-2">How the portal reminds you. Saved in this browser.</p></header>
                <Card className="flex-row items-center p-4 md:p-5">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-sunken"><Bell className="size-[18px]" strokeWidth={1.6} /></span>
                  <div className="mr-auto min-w-0">
                    <p className="font-semibold">Query slot alerts</p>
                    <p className="text-[13px] text-ink-2">
                      {notify.state === "unsupported" ? "This browser does not support notifications." : notify.state === "blocked" ? "Notifications are blocked. Allow them for this site in your browser settings, then come back." : "A browser notification 2 minutes before a query slot starts. Works while the portal is open in a tab."}
                    </p>
                  </div>
                  <Switch aria-label="Query slot alerts" checked={notify.state === "on"} onCheckedChange={notify.toggle} disabled={notify.state === "unsupported" || notify.state === "blocked"} />
                </Card>
              </>
            )}

            {section === "tabs" && (
              <>
                <header className="md:pr-12"><h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Workflow / </span>Tabs</h2><p className="mt-1 text-[13px] text-ink-2">Choose what shows in the nav and the mobile bar. Roster and TL Slots always stay on, and everything comes back when you sign out.</p></header>
                <Card className="gap-0 px-4 py-0 md:px-5">
                  {MODULES.filter((m) => m.enabled && !m.pinned).map((m, i) => {
                    const Icon = MODULE_ICON[m.icon];
                    const on = !hidden.includes(m.key);
                    return (
                      <div key={m.key} className={cn("flex items-center gap-4 py-3.5", i > 0 && "border-t border-line")}>
                        <Icon className="size-[20px] shrink-0 text-ink-2" />
                        <p className="mr-auto min-w-0 truncate font-medium">{m.label}</p>
                        <Switch aria-label={`Show ${m.label}`} checked={on} onCheckedChange={() => toggleTab(m.key)} />
                      </div>
                    );
                  })}
                </Card>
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
          <DialogDescription className="sr-only">Account and portal settings</DialogDescription>
        </DialogContent>
    </Dialog>
  );
}
