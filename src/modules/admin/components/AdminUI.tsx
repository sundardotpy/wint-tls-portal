"use client";
// The small interactive pieces of the admin page: the password form, a row of action buttons with one result area, and one setting's form.

import { useActionState, useRef, useState, useTransition } from "react";
import { Button } from "@/core/ui/Button";
import { cn } from "@/core/ui/cn";
import type { SettingDef } from "@/core/config-defs";
import type { SettingStatus } from "@/core/config";
import { clearSavedSetting, previewMessage, resetMessage, saveMessage, saveSetting, sendMessage, unlock, type Res } from "../actions";

const input = "min-h-11 w-full rounded-[14px] border border-line bg-surface px-3.5 text-base outline-none focus:border-ink md:text-sm";

function Result({ res }: { res: Res }) {
  return (
    <div role="status" className={cn("rounded-[14px] px-3.5 py-2.5 text-[13px]", res.ok ? "bg-brand-50 text-brand-700" : "bg-leave-bg text-leave")}>
      <p className="font-medium">{res.message}</p>
      {res.text && <pre className="mt-2 whitespace-pre-wrap font-sans text-ink">{res.text}</pre>}
    </div>
  );
}

export function GateForm() {
  const [res, act, pending] = useActionState(unlock, null);
  return (
    <form action={act} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink-2">Admin password</span>
        <input name="password" type="password" autoComplete="off" required autoFocus className={input} />
      </label>
      {res && !res.ok && <p role="alert" className="rounded-[14px] bg-leave-bg px-3.5 py-2.5 text-sm font-medium text-leave">{res.message}</p>}
      <Button variant="primary" disabled={pending}>{pending ? "Checking…" : "Unlock"}</Button>
    </form>
  );
}

/** Buttons that each run a server action; the last answer shows underneath. A button with `confirm` asks first. */
export function Runs({ actions }: { actions: { label: string; run: () => Promise<Res>; confirm?: string }[] }) {
  const [res, setRes] = useState<Res | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button key={a.label} disabled={pending} onClick={() => { if (a.confirm && !window.confirm(a.confirm)) return; start(async () => setRes(await a.run())); }}>{a.label}</Button>
        ))}
      </div>
      {pending && <p className="text-[13px] text-ink-2">Working…</p>}
      {res && !pending && <Result res={res} />}
    </div>
  );
}

const SOURCE = { admin: "Saved here", env: "From the environment", none: "Not set" } as const;

/** One setting: where it comes from now, a box to save a new value, and Clear. A secret is never shown again, only its last four characters. */
/** `def` is the plain part of a setting definition: its validation function stays on the server. */
export function SettingField({ def, status }: { def: Pick<SettingDef, "key" | "label" | "secret" | "hint">; status: SettingStatus }) {
  const [res, act, pending] = useActionState(saveSetting, null);
  const [clearing, start] = useTransition();
  const [cleared, setCleared] = useState<Res | null>(null);
  const shown = status.source === "none" ? null : def.secret ? status.last4 : status.value;
  return (
    <div className="flex flex-col gap-2 border-t border-line py-4 first:border-0 first:pt-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[14px] font-semibold">{def.label}</span>
        <code className="text-[11px] text-ink-3">{def.key}</code>
        <span className={cn("ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-semibold", status.source === "admin" ? "bg-brand-50 text-brand-700" : status.source === "env" ? "bg-sunken text-ink-2" : "bg-extra-bg text-extra")}>
          {SOURCE[status.source]}{shown ? ` · ${shown}` : ""}
        </span>
      </div>
      <p className="text-[12px] text-ink-2">{def.hint}</p>
      <form action={act} className="flex flex-wrap gap-2">
        <input type="hidden" name="key" value={def.key} />
        <input name="value" type={def.secret ? "password" : "text"} autoComplete="off" spellCheck={false} placeholder={def.secret ? "Paste a new value" : "New value"} className={cn(input, "min-w-0 flex-1 basis-60")} />
        <Button variant="primary" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        {status.source === "admin" && (
          <Button type="button" disabled={clearing} onClick={() => start(async () => setCleared(await clearSavedSetting(def.key)))}>Clear</Button>
        )}
      </form>
      {res && <Result res={res} />}
      {!res && cleared && <Result res={cleared} />}
    </div>
  );
}

/** The wording of one Slack message. Placeholders in {braces} are filled in when it posts; click one to add it where the cursor is. */
export function MessageEditor({ kind, title, initial, defaultText, custom, placeholders }: {
  kind: "morning" | "evening"; title: string; initial: string; defaultText: string; custom: boolean; placeholders: { name: string; what: string }[];
}) {
  const [text, setText] = useState(initial);
  const [saved, save, saving] = useActionState(saveMessage, null);
  const [other, setOther] = useState<Res | null>(null);
  const [busy, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const insert = (name: string) => {
    const el = box.current, at = el?.selectionStart ?? text.length, end = el?.selectionEnd ?? at;
    const next = text.slice(0, at) + `{${name}}` + text.slice(end);
    setText(next);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + name.length + 2, at + name.length + 2); });
  };
  const shown = other ?? saved;
  return (
    <form action={save} className="flex flex-col gap-3 border-t border-line pt-5 first:border-0 first:pt-0">
      <input type="hidden" name="kind" value={kind} />
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[14px] font-semibold">{title}</span>
        <span className={cn("ml-auto rounded-full px-2.5 py-0.5 text-[11px] font-semibold", custom ? "bg-brand-50 text-brand-700" : "bg-sunken text-ink-2")}>{custom ? "Your wording" : "Default wording"}</span>
      </div>
      <textarea ref={box} name="text" value={text} onChange={(e) => { setText(e.target.value); setOther(null); }} rows={9} spellCheck={false} aria-label={`${title} wording`}
        className="w-full rounded-[14px] border border-line bg-surface px-3.5 py-3 font-mono text-[13px] leading-5 outline-none focus:border-ink" />
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[12px] text-ink-3">Add:</span>
        {placeholders.map((p) => (
          <button key={p.name} type="button" title={p.what} onClick={() => insert(p.name)} className="rounded-full border border-line bg-surface px-2.5 py-1 font-mono text-[11px] text-ink-2 hover:bg-sunken">{`{${p.name}}`}</button>
        ))}
      </div>
      <p className="text-[12px] text-ink-3">Slack formatting works: *bold*, _italic_, :emoji:. Hover a placeholder to see what it becomes.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={saving || busy}>{saving ? "Saving…" : "Save"}</Button>
        <Button type="button" disabled={busy} onClick={() => start(async () => setOther(await previewMessage(kind, text)))}>{kind === "evening" ? "Preview (sample numbers)" : "Preview"}</Button>
        {kind === "evening" && <Button type="button" disabled={busy} onClick={() => start(async () => setOther(await previewMessage(kind, text, true)))}>Preview with Robylon data</Button>}
        <Button type="button" disabled={busy} onClick={() => { if (window.confirm("Post this to the daily Slack channel now, with real data? It is sent as it is in the box, saved or not.")) start(async () => setOther(await sendMessage(kind, text))); }}>Send to channel</Button>
        {(custom || text !== defaultText) && (
          <Button type="button" disabled={busy} onClick={() => start(async () => { const r = await resetMessage(kind); setOther(r); if (r.ok) setText(defaultText); })}>Reset to default</Button>
        )}
      </div>
      {shown && <Result res={shown} />}
    </form>
  );
}
