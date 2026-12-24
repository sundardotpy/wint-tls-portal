"use client";
// The small interactive pieces of the admin page: the password form, a row of action buttons with one result area, and one setting's form.

import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "cn";
import type { SettingDef } from "@/core/config-defs";
import type { SettingStatus } from "@/core/config";
import { clearSavedSetting, saveSetting, unlock, type Res } from "../actions";
import { ConfirmButton } from "@/core/ui/ConfirmButton";


function Result({ res }: { res: Res }) {
  return (
    <Alert role="status" variant={res.ok ? "success" : "destructive"}><div className="min-w-0 flex-1">
      <p>{res.message}</p>
      {res.text && <pre className="mt-2 whitespace-pre-wrap font-sans font-normal text-ink">{res.text}</pre>}
    </div></Alert>
  );
}

export function GateForm() {
  const [res, act, pending] = useActionState(unlock, null);
  return (
    <form action={act} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ink-2">Admin password</span>
        <Input name="password" type="password" autoComplete="off" required autoFocus />
      </label>
      {res && !res.ok && <Alert variant="destructive">{res.message}</Alert>}
      <Button disabled={pending}>{pending ? "Checking…" : "Unlock"}</Button>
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
          a.confirm
            ? <ConfirmButton key={a.label} variant="outline" disabled={pending} title={a.confirm} action={a.label} onConfirm={() => start(async () => setRes(await a.run()))}>{a.label}</ConfirmButton>
            : <Button key={a.label} variant="outline" disabled={pending} onClick={() => start(async () => setRes(await a.run()))}>{a.label}</Button>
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
        <Badge variant="secondary" className={cn("ml-auto", status.source === "admin" ? "bg-brand-50 text-brand-700" : status.source === "env" ? "bg-sunken text-ink-2" : "bg-extra-bg text-extra")}>
          {SOURCE[status.source]}{shown ? ` · ${shown}` : ""}
        </Badge>
      </div>
      <p className="text-[12px] text-ink-2">{def.hint}</p>
      <form action={act} className="flex flex-wrap gap-2">
        <input type="hidden" name="key" value={def.key} />
        <Input name="value" type={def.secret ? "password" : "text"} autoComplete="off" spellCheck={false} placeholder={def.secret ? "Paste a new value" : "New value"} className="min-w-0 flex-1 basis-60" />
        <Button disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        {status.source === "admin" && (
          <Button variant="outline" type="button" disabled={clearing} onClick={() => start(async () => setCleared(await clearSavedSetting(def.key)))}>Clear</Button>
        )}
      </form>
      {res && <Result res={res} />}
      {!res && cleared && <Result res={cleared} />}
    </div>
  );
}
