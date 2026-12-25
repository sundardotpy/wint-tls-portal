"use client";
// Admin > Controls: every control in groups, with a search. A switch or a list saves on the click; a number, time, text or set of choices
// shows Save once it differs. A risky one asks first. The limits are checked on the server.
import { useId, useState, useTransition } from "react";
import { cn } from "cn";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { OptionSelect } from "@/core/ui/OptionSelect";
import { SearchInput } from "@/core/ui/SearchInput";
import { Segmented } from "@/core/ui/Segmented";
import { TitledCard } from "@/core/ui/TitledCard";
import { saveControl, type Res } from "../actions";
import type { ControlView } from "../queries";
import { attempt } from "./AdminUI";

type Group = { title: string; hint: string; controls: ControlView[] };

const clock = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/** A stored value in words. */
function words(c: ControlView, v: string): string {
  if (c.type === "switch") return v === "on" ? "On" : "Off";
  if (c.type === "time") return clock(v);
  if (c.type === "number") return `${v} ${v === "1" ? c.unit!.replace(/s$/, "") : c.unit}`;
  if (c.type === "select") return c.options!.find((o) => o.value === v)?.label ?? v;
  if (c.type === "multi") {
    const picked = v.split(",").filter((x) => x !== "none");
    return !picked.length ? "None" : picked.length === c.options!.length ? "All" : c.options!.filter((o) => picked.includes(o.value)).map((o) => o.label).join(", ");
  }
  return v;
}

function ControlRow({ c }: { c: ControlView }) {
  const id = useId();
  const [draft, setDraft] = useState(c.value);
  const [seen, setSeen] = useState(c.value);
  const [res, setRes] = useState<Res | null>(null);
  /** What waits for a yes: a value, or null for a reset. */
  const [ask, setAsk] = useState<{ value: string | null } | null>(null);
  const [pending, start] = useTransition();
  // The saved value changed (a save, a reset, or someone else): show it.
  if (seen !== c.value) { setSeen(c.value); setDraft(c.value); }

  const instant = c.type === "switch" || c.type === "select";
  const dirty = draft !== c.value;
  const changed = c.value !== c.fallback;

  const run = (value: string | null) => start(async () => {
    const r = await attempt(() => saveControl(c.key, value));
    setRes(r);
    if (!r.ok && (instant || value === null)) setDraft(c.value);
  });
  const submit = (value: string | null) => { setRes(null); if (c.confirm) setAsk({ value }); else run(value); };
  const pick = (value: string) => { setDraft(value); if (value !== c.value) submit(value); };
  const type = (value: string) => { setDraft(value); setRes(null); };

  const picked = draft.split(",").filter((x) => x && x !== "none");
  const toggle = (v: string, on: boolean) => type(c.options!.map((o) => o.value).filter((o) => (o === v ? on : picked.includes(o))).join(",") || "none");
  const bad = res && !res.ok;
  const field = { id, disabled: pending, "aria-describedby": `${id}-hint ${id}-note`, "aria-invalid": bad || undefined };
  const wide = c.type === "multi" || c.type === "text";

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (dirty) submit(draft); }}
      className={cn("grid gap-x-6 gap-y-2.5 border-t border-line py-4 first:border-0 first:pt-0 last:pb-0", !wide && "grid-cols-[minmax(0,1fr)_auto] items-start")}>
      {c.type === "multi" ? <p id={`${id}-label`} className="text-[14px] font-semibold">{c.label}</p> : <label htmlFor={id} className="self-center text-[14px] font-semibold md:self-start">{c.label}</label>}
      {/* Beside the control on a wide screen, under both on a phone. */}
      <p id={`${id}-hint`} className={cn("-mt-1.5 text-[12px] leading-5 text-ink-2", !wide && "order-1 col-span-2 md:order-none md:col-span-1")}>{c.hint}</p>

      <div className={cn("flex flex-wrap items-center gap-2", !wide && "justify-end md:col-start-2 md:row-span-2 md:row-start-1")}>
        {c.type === "switch" && <Switch {...field} checked={draft === "on"} onCheckedChange={(on) => pick(on ? "on" : "off")} />}
        {c.type === "select" && <OptionSelect aria-label={c.label} size="sm" className="w-32" value={draft} onChange={pick} options={[...c.options!]} />}
        {c.type === "number" && (
          <>
            <Input {...field} type="number" inputMode="decimal" min={c.min} max={c.max} step={c.step ?? 1} value={draft} onChange={(e) => type(e.target.value)} className="w-20 text-right tabular-nums" />
            <span className="w-14 text-[12px] text-ink-2">{c.unit}</span>
          </>
        )}
        {c.type === "time" && <Input {...field} type="time" min={c.min} max={c.max} value={draft} onChange={(e) => type(e.target.value)} className="w-36 md:w-32" />}
        {c.type === "text" && <Input {...field} spellCheck={false} autoComplete="off" value={draft} onChange={(e) => type(e.target.value)} className="min-w-0 flex-1 basis-60 font-mono md:text-[13px]" />}
        {c.type === "multi" && (
          <div role="group" aria-labelledby={`${id}-label`} aria-describedby={`${id}-hint`} className="flex flex-wrap gap-x-5 gap-y-1">
            {c.options!.map((o) => (
              <label key={o.value} className="flex min-h-8 cursor-pointer items-center gap-2 text-[13px] pointer-coarse:min-h-10">
                <Checkbox checked={picked.includes(o.value)} disabled={pending} onCheckedChange={(on) => toggle(o.value, on === true)} />{o.label}
              </label>
            ))}
          </div>
        )}
      </div>

      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] text-ink-3", !wide && "order-2 col-span-2")}>
        {(changed || dirty || c.source !== "none") && (
          <span className="min-w-0 break-words">
            Default: {words(c, c.fallback)}
            {c.by ? <> · Set by {c.by}, {c.at}</> : c.source === "env" && " · From the environment"}
          </span>
        )}
        {c.source === "admin" && !dirty && <Button type="button" variant="link" size="sm" className="px-0" disabled={pending} onClick={() => submit(null)} aria-label={`Reset ${c.label}`}>Reset</Button>}
        <span id={`${id}-note`} role="status" className={cn("font-medium", bad ? "text-leave" : "text-brand-700")}>{pending ? <span className="text-ink-2">Saving…</span> : res?.message}</span>
        {dirty && !instant && (
          <span className="ml-auto flex gap-2">
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => type(c.value)}>Cancel</Button>
            <Button size="sm" disabled={pending} aria-label={`Save ${c.label}`}>Save</Button>
          </span>
        )}
      </div>

      {c.confirm && (
        <AlertDialog open={ask !== null} onOpenChange={(open) => { if (!open) setAsk(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{ask?.value === null ? `Put “${c.label}” back to the default?` : `Change “${c.label}”?`}</AlertDialogTitle>
              <AlertDialogDescription className="break-words">
                {words(c, c.value)} → {words(c, ask?.value ?? c.fallback)}. {c.confirm}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => { if (instant) setDraft(c.value); }}>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => { if (ask) run(ask.value); }}>{ask?.value === null ? "Reset" : "Change"}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </form>
  );
}

export function ControlsPanel({ groups }: { groups: Group[] }) {
  const [q, setQ] = useState("");
  const [only, setOnly] = useState("all");
  const changed = groups.flatMap((g) => g.controls).filter((c) => c.value !== c.fallback).length;
  const find = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = groups.map((g) => ({ ...g, controls: g.controls.filter((c) => {
    const text = `${g.title} ${c.label} ${c.hint}`.toLowerCase();
    return (only === "all" || c.value !== c.fallback) && find.every((w) => text.includes(w));
  }) })).filter((g) => g.controls.length);
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={setQ} label="Search controls" className="min-w-0 flex-1 basis-60" />
        <Segmented label="Which controls" square value={only} onChange={setOnly} items={[{ value: "all", label: "All" }, { value: "changed", label: `Changed (${changed})` }]} />
      </div>
      {!shown.length && <Empty>{find.length ? `No control matches “${q.trim()}”.` : "Every control is at its default."}</Empty>}
      {shown.map((g) => (
        <TitledCard key={g.title} title={g.title} hint={g.hint}>
          <div>{g.controls.map((c) => <ControlRow key={c.key} c={c} />)}</div>
        </TitledCard>
      ))}
    </div>
  );
}
