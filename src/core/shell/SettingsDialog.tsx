"use client";
// The settings dialog: Account, Preferences (slot alerts), Tabs (hide nav items), VIPs (Slack ids whose case replies
// alert), API Keys (your own Ollama key) and Robylon (your own Robylon sign-in, used by the 6:30 PM queue check).

import { useEffect, useState, useTransition } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { Bell, ExternalLink, HelpCircle, KeyRound, PanelTop, Plug, Plus, Star, SlidersHorizontal, Trash2, UserRound, X } from "lucide-react";
import { HIDDEN_TABS_COOKIE, MODULES, parseHidden } from "@/modules/registry";
import { MODULE_ICON } from "./icons";
import { addVip, listVips, removeVip, type Vip } from "@/modules/cases/actions";
import { cn } from "../ui/cn";
import { logout } from "@/app/login/actions";
import { removeAiKey, saveAiKey } from "../ai-keys-actions";
import { disconnectRobylon } from "@/modules/robylon/actions";
import { Select } from "../ui/Select";
import { useNotify } from "./SlotNotifier";
import { OPEN_SETTINGS, type RobylonConn, type Section, type SettingsKey } from "./settings-events";

const PROVIDERS = [{ id: "ollama", label: "Ollama", kind: "LLM" }];
const NAV: { id: Section; label: string; icon: typeof UserRound; group: string }[] = [
  { id: "account", label: "Manage Account", icon: UserRound, group: "Account" },
  { id: "prefs", label: "Preferences", icon: SlidersHorizontal, group: "Workflow" },
  { id: "tabs", label: "Tabs", icon: PanelTop, group: "Workflow" },
  { id: "vips", label: "VIPs", icon: Star, group: "Workflow" },
  { id: "keys", label: "API Keys (BYOK)", icon: KeyRound, group: "Connections" },
  { id: "robylon", label: "Robylon", icon: Plug, group: "Connections" },
];

/** Settings in a dialog. Opened from the avatar menu, or from anywhere with openSettings(). */
export function SettingsDialog({ user, keys, robylon, initial }: { user: string; keys: SettingsKey[]; robylon: RobylonConn; initial?: { section: Section; addKey: boolean } }) {
  const [open, setOpen] = useState(Boolean(initial));
  const [section, setSection] = useState<Section>(initial?.section ?? "account");
  const [adding, setAdding] = useState(Boolean(initial?.addKey));
  const [provider, setProvider] = useState("ollama");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [help, setHelp] = useState(false);
  const notify = useNotify();
  const router = useRouter();
  const [vips, setVips] = useState<Vip[] | null>(null);
  const [vipId, setVipId] = useState("");
  const [vipError, setVipError] = useState<string | null>(null);
  useEffect(() => { if (open && section === "vips" && vips === null) listVips().then(setVips).catch(() => setVips([])); }, [open, section, vips]);
  const saveVip = () => start(async () => {
    setVipError(null);
    const r = await addVip(vipId);
    if (!r.ok) { setVipError(r.error); return; }
    setVipId(""); setVips(await listVips());
  });
  const dropVip = (id: string) => start(async () => { await removeVip(id); setVips(await listVips()); });
  const [hidden, setHidden] = useState<string[]>(() => parseHidden(document.cookie.split("; ").find((c) => c.startsWith(HIDDEN_TABS_COOKIE + "="))?.slice(HIDDEN_TABS_COOKIE.length + 1)));
  const toggleTab = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    setHidden(next);
    document.cookie = `${HIDDEN_TABS_COOKIE}=${next.join(",")}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
    router.refresh(); // the server draws the nav from this cookie
  };

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ section: Section; addKey: boolean }>).detail;
      setSection(d?.section ?? "account"); setAdding(Boolean(d?.addKey)); setError(null); setValue(""); setOpen(true);
    };
    window.addEventListener(OPEN_SETTINGS, on);
    return () => window.removeEventListener(OPEN_SETTINGS, on);
  }, []);

  const save = () => start(async () => {
    setError(null);
    const r = await saveAiKey({ provider, key: value });
    if (!r.ok) { setError(r.error); return; }
    setValue(""); setAdding(false);
    window.dispatchEvent(new Event("wtl:keys-changed"));
  });
  const remove = (p: string) => start(async () => { await removeAiKey(p); window.dispatchEvent(new Event("wtl:keys-changed")); });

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

            {section === "vips" && (
              <>
                <header className="md:pr-12"><h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Workflow / </span>VIPs</h2><p className="mt-1 text-[13px] text-ink-2">Replies from these people in a tracked case thread alert the TL channel and everyone&apos;s browser, and flag the case as Action needed. With no VIPs, every reply alerts. This list is shared by all TLs.</p></header>
                <form className="flex flex-col gap-2 md:flex-row" onSubmit={(e) => { e.preventDefault(); saveVip(); }}>
                  <input value={vipId} onChange={(e) => setVipId(e.target.value)} placeholder="Slack member ID, e.g. U09HZTDQZBP" aria-label="Slack member ID" autoComplete="off"
                    className="min-h-12 min-w-0 flex-1 rounded-[14px] border border-line bg-surface px-3.5 text-base md:text-sm" />
                  <button disabled={pending || !vipId.trim()} className="flex items-center justify-center gap-2 rounded-[14px] bg-ink px-4 py-2.5 text-[14px] font-semibold text-surface disabled:opacity-40"><Plus className="size-4" />Add VIP</button>
                </form>
                {vipError && <p role="alert" className="rounded-[12px] bg-leave-bg px-3 py-2 text-[13px] text-leave">{vipError}</p>}
                {vips !== null && vips.length === 0 && <p className="text-[13px] text-ink-3">No VIPs yet, so every reply alerts.</p>}
                {(vips ?? []).map((v) => (
                  <div key={v.slackUserId} className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-4 md:rounded-[22px] md:p-5">
                    <span className="flex size-10 items-center justify-center rounded-[12px] bg-sunken"><Star className="size-[18px]" strokeWidth={1.6} /></span>
                    <div className="mr-auto min-w-0"><p className="truncate font-semibold">{v.name ?? "Name not found"}</p><p className="text-[13px] text-ink-2">{v.slackUserId} · added by {v.addedBy}</p></div>
                    <button type="button" onClick={() => dropVip(v.slackUserId)} disabled={pending} aria-label={`Remove ${v.name ?? v.slackUserId}`} className="flex items-center gap-1.5 rounded-[12px] border border-line px-3 py-2 text-[13px] text-ink-2 hover:bg-sunken"><Trash2 className="size-4" />Remove</button>
                  </div>
                ))}
              </>
            )}

            {section === "keys" && (
              <>
                <header className="md:pr-12">
                  <h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Connections / </span>API Keys (BYOK)</h2>
                  <p className="mt-1 text-[13px] text-ink-2">Manage external API credentials. The AI analysis on Leave analytics runs on your own key.</p>
                </header>
                <div className="flex items-center gap-3">
                  <h3 className="mr-auto text-[16px] font-semibold md:text-[18px]">Bring Your Own Keys</h3>
                  {!adding && <button type="button" onClick={() => { setAdding(true); setError(null); }} className="flex items-center gap-2 rounded-[14px] bg-ink px-4 py-2.5 text-[14px] font-semibold text-surface"><Plus className="size-4" />Add Key</button>}
                </div>

                {adding && (
                  <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-4 md:rounded-[22px] md:p-5">
                    <div><p className="font-semibold">Add API Key</p><p className="text-[13px] text-ink-2">Select a provider and enter your API key.</p></div>
                    <Select aria-label="Provider" value={provider} onChange={setProvider} options={PROVIDERS.map((p) => ({ value: p.id, label: `${p.label} · ${p.kind}` }))} />
                    <input type="password" autoComplete="off" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="Paste your Ollama API key"
                      className="min-h-12 rounded-[14px] border border-line bg-surface px-3.5 text-base md:text-sm" />
                    <p className="text-[12px] text-ink-3">It is stored encrypted and only used for your own analyses.</p>
                    <button type="button" onClick={() => setHelp(true)} className="flex w-fit items-center gap-1.5 text-[13px] font-medium text-brand-700 underline underline-offset-2"><HelpCircle className="size-4" />I don&apos;t know how to get an Ollama key</button>
                    {error && <p role="alert" className="rounded-[12px] bg-leave-bg px-3 py-2 text-[13px] text-leave">{error}</p>}
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => { setAdding(false); setValue(""); setError(null); }} className="rounded-[12px] border border-line px-4 py-2 text-[13px]">Cancel</button>
                      <button type="button" onClick={save} disabled={pending || !value.trim()} className="rounded-[12px] bg-ink px-5 py-2 text-[13px] font-semibold text-surface disabled:opacity-40">{pending ? "Checking…" : "Save"}</button>
                    </div>
                  </div>
                )}

                {keys.length === 0 && !adding && (
                  <div className="flex flex-col items-center gap-2 rounded-[22px] border border-dashed border-line px-6 py-14 text-center text-ink-2">
                    <KeyRound className="size-9 text-ink-3" strokeWidth={1.4} /><p>No API keys added yet</p>
                  </div>
                )}
                {keys.map((k) => (
                  <div key={k.provider} className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-4 md:rounded-[22px] md:p-5">
                    <span className="flex size-10 items-center justify-center rounded-[12px] bg-sunken"><KeyRound className="size-[18px]" strokeWidth={1.6} /></span>
                    <div className="mr-auto min-w-0"><p className="font-semibold">{PROVIDERS.find((p) => p.id === k.provider)?.label ?? k.provider}</p><p className="text-[13px] text-ink-2">Key ending {k.last4} · added {new Date(k.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p></div>
                    <button type="button" onClick={() => remove(k.provider)} disabled={pending} aria-label={`Remove ${k.provider} key`} className="flex items-center gap-1.5 rounded-[12px] border border-line px-3 py-2 text-[13px] text-ink-2 hover:bg-sunken"><Trash2 className="size-4" />Remove</button>
                  </div>
                ))}
              </>
            )}

            {section === "robylon" && (
              <>
                <header className="md:pr-12">
                  <h2 className="text-[20px] font-semibold tracking-tight md:text-[26px]"><span className="hidden text-ink-3 md:inline">Connections / </span>Robylon</h2>
                  <p className="mt-1 text-[13px] text-ink-2">Robylon has no API key, so a person signs in with their own Robylon account (Admin or Super-admin). The 6:30 PM queue check in Slack reads Robylon with the account named in ROBYLON_SYNC_USER, so that person connects here once. The sign-in is stored encrypted and is read-only.</p>
                </header>
                <div className="flex items-center gap-4 rounded-[20px] border border-line bg-surface p-4 md:rounded-[22px] md:p-5">
                  <span className="flex size-10 items-center justify-center rounded-[12px] bg-sunken"><Plug className="size-[18px]" strokeWidth={1.6} /></span>
                  <div className="mr-auto min-w-0">
                    <p className="font-semibold">{robylon ? "Connected" : "Not connected"}</p>
                    <p className="text-[13px] text-ink-2">{robylon ? `${user}'s Robylon login · connected ${new Date(robylon.connectedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "Sign in to Robylon so the portal can read the queue with your account."}</p>
                  </div>
                  <a href="/api/robylon/connect" className="rounded-[12px] bg-ink px-4 py-2 text-[13px] font-semibold text-surface">{robylon ? "Reconnect" : "Connect Robylon"}</a>
                  {robylon && <button type="button" onClick={() => start(async () => { await disconnectRobylon(); router.refresh(); })} disabled={pending} className="flex items-center gap-1.5 rounded-[12px] border border-line px-3 py-2 text-[13px] text-ink-2 hover:bg-sunken"><Trash2 className="size-4" />Disconnect</button>}
                </div>
                <p className="text-[12px] text-ink-3">On the Robylon sign-in page, tick the workspace to include and press Connect. If the sign-in stops working, press Reconnect.</p>
              </>
            )}
          </section>
          <Dialog.Description className="sr-only">Account and API key settings</Dialog.Description>

          <Dialog.Root open={help} onOpenChange={setHelp}>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-[60] bg-ink/50" />
              <Dialog.Content className="fixed left-1/2 top-1/2 z-[60] flex max-h-[92dvh] w-[94vw] max-w-[760px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-[24px] border border-line bg-canvas p-6 shadow-2xl outline-none">
                <Dialog.Close aria-label="Close" className="absolute right-4 top-4 flex size-9 items-center justify-center rounded-full bg-sunken text-ink-2 hover:text-ink"><X className="size-4" /></Dialog.Close>
                <Dialog.Title className="pr-10 text-[20px] font-semibold">How to get your Ollama key</Dialog.Title>
                <Dialog.Description className="text-[13px] leading-5 text-ink-2">Open ollama.com and sign in or create a free account, then follow the recording to create your key. Paste it into the Add Key box.</Dialog.Description>
                <a href="https://ollama.com/" target="_blank" rel="noopener noreferrer" className="flex w-fit items-center gap-2 rounded-[14px] bg-ink px-4 py-2.5 text-[14px] font-semibold text-surface">
                  <ExternalLink className="size-4" />Open ollama.com
                </a>
                {/* eslint-disable-next-line @next/next/no-img-element -- an animated GIF; next/image does not animate it */}
                <img src="/ollama-api-key.gif" alt="Screen recording: creating an API key on ollama.com" className="w-full rounded-[18px] border border-line" />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
