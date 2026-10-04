"use client";

import { useMemo, useState, useTransition } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Plus, Search, X } from "lucide-react";
import { Avatar } from "@/core/ui/Avatar";
import { Button } from "@/core/ui/Button";
import { LevelTag, Tag } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import { addPerson, disablePerson, editPerson, enablePerson, type ActionResult } from "../actions";
import { DEPARTMENTS, LEVELS, TEAM_NAME, type PersonRow } from "../types";
import { disableBlocker } from "../validate";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

/** "3 mo", "1 yr 2 mo": how long someone has been on CX, counted from the start of their training. */
export function tenure(joinedOn: string | null, today: string): string | null {
  if (!joinedOn) return null;
  const [y1, m1, d1] = joinedOn.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (months < 0) return "starts soon";
  if (months < 1) return "under a month";
  const y = Math.floor(months / 12); months %= 12;
  return y ? `${y} yr${months ? ` ${months} mo` : ""}` : `${months} mo`;
}

type Modal = { kind: "add" } | { kind: "edit"; p: PersonRow } | { kind: "disable"; p: PersonRow } | null;

export function PeopleView({ people, today }: { people: PersonRow[]; today: string }) {
  const [tab, setTab] = useState<"active" | "inactive">("active");
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const active = people.filter((p) => p.isActive);
  const inactive = people.filter((p) => !p.isActive);
  const tls = active.filter((p) => p.team === "tl");
  const list = (tab === "active" ? active : inactive).filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const daysAgo = (iso: string | null, n: number) => !!iso && (Date.parse(today) - Date.parse(iso)) / 864e5 <= n;
  const recentJoins = active.filter((p) => daysAgo(p.joinedOn, 30)).length;
  const recentExits = inactive.filter((p) => daysAgo(p.exitOn, 90)).length;

  const groups = useMemo(() => {
    const m = new Map<string, PersonRow[]>();
    for (const p of list) {
      const key = tab === "inactive" ? (p.exitKind === "moved_department" ? "Moved to another department" : "Left the company") : TEAM_NAME[p.team];
      m.set(key, [...(m.get(key) ?? []), p]);
    }
    return [...m.entries()];
  }, [list, tab]);

  const run = (fn: () => Promise<ActionResult>, done?: () => void) => {
    setError(null);
    start(async () => { const r = await fn(); if (r.ok) { setModal(null); done?.(); } else setError(r.error); });
  };

  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3 pb-5 pt-4 md:pt-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Current CX</h1>
          <p className="mt-1 text-[13px] text-ink-2">Who is on the floor. Turn someone off when they leave or move teams, and the roster follows.</p>
        </div>
        <Button variant="primary" onClick={() => { setError(null); setModal({ kind: "add" }); }}><Plus className="size-4" />Add a person</Button>
      </header>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[[active.filter((p) => p.team === "ir").length, "Associates"], [tls.length, "Team leads"], [recentJoins, "Joined in 30 days"], [recentExits, "Left or moved in 90 days"]].map(([v, l]) => (
          <div key={l as string} className="rounded-[18px] border border-line bg-surface px-4 py-3">
            <p className="text-[28px] font-light leading-9">{v}</p>
            <p className="text-[12px] text-ink-2">{l}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-full bg-sunken p-1" role="tablist">
          {([["active", `Active · ${active.length}`], ["inactive", `Inactive · ${inactive.length}`]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={cn("rounded-full px-4 py-1.5 text-sm transition-colors", tab === k ? "bg-surface font-semibold shadow-[0_2px_8px_rgba(27,26,23,0.10)]" : "font-medium text-ink-2")}>{l}</button>
          ))}
        </div>
        <label className="relative block w-full sm:ml-auto sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search by name"
            className="min-h-11 w-full rounded-[16px] border border-line bg-surface pl-10 pr-3 text-base outline-none focus:border-ink sm:text-sm" />
        </label>
      </div>

      {groups.length === 0 && <p className="rounded-[14px] bg-sunken px-4 py-8 text-center text-sm text-ink-2">{q ? `No one called “${q}”.` : tab === "inactive" ? "Nobody has been turned off." : "No active people."}</p>}
      <div className="flex flex-col gap-5">
        {groups.map(([title, rows]) => (
          <section key={title}>
            <h2 className="mb-2 px-1 text-[12px] font-semibold text-ink-2">{title} · {rows.length}</h2>
            <ul className="overflow-hidden rounded-[20px] border border-line bg-surface">
              {rows.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-3 first:border-0">
                  <Avatar name={p.name} src={p.avatarUrl} size={38} strong={p.team === "tl"} />
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="flex items-center gap-1.5">
                      <span className="truncate text-[14px] font-semibold">{p.name}</span>
                      {p.team === "ir" && <LevelTag level={p.level} />}
                      {p.team !== "ir" && p.level && <LevelTag level={p.level} />}
                    </p>
                    <p className="truncate text-[12px] text-ink-2">
                      {p.team === "ir" ? (p.tlName ? `Team ${p.tlName}` : "No TL assigned") : TEAM_NAME[p.team]}
                      {p.joinedOn && <> · joined {fmtDate(p.joinedOn)}{p.isActive && tenure(p.joinedOn, today) ? ` (${tenure(p.joinedOn, today)})` : ""}</>}
                    </p>
                  </div>
                  {!p.isActive && (
                    <div className="flex items-center gap-2 text-[12px] text-ink-2">
                      <Tag kind={p.exitKind === "moved_department" ? "extra" : "neutral"}>{p.exitKind === "moved_department" ? `To ${p.movedTo}` : "Left company"}</Tag>
                      {p.exitOn && <span>{fmtDate(p.exitOn)}</span>}
                    </div>
                  )}
                  <div className="flex gap-2">
                    {p.isActive ? (
                      <>
                        <Button onClick={() => { setError(null); setModal({ kind: "edit", p }); }} className="min-h-9 px-3 text-[13px]">Edit</Button>
                        <Button onClick={() => { setError(null); setModal({ kind: "disable", p }); }} className="min-h-9 px-3 text-[13px] text-leave">Turn off</Button>
                      </>
                    ) : (
                      <Button disabled={pending} onClick={() => run(() => enablePerson(p.id))} className="min-h-9 px-3 text-[13px]">Turn back on</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <Sheet open={!!modal} onClose={() => setModal(null)} title={modal?.kind === "add" ? "Add a person" : modal?.kind === "edit" ? `Edit ${modal.p.name}` : modal?.kind === "disable" ? `Turn off ${modal.p.name}` : ""}>
        {modal?.kind === "add" && <AddForm tls={tls} today={today} pending={pending} error={error} onSubmit={(v) => run(() => addPerson(v))} />}
        {modal?.kind === "edit" && <EditForm p={modal.p} tls={tls.filter((t) => t.id !== modal.p.id)} pending={pending} error={error} onSubmit={(v) => run(() => editPerson(v))} />}
        {modal?.kind === "disable" && <DisableForm p={modal.p} today={today} pending={pending} error={error} onSubmit={(v) => run(() => disablePerson(v))} />}
      </Sheet>
    </div>
  );
}

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#1b1a17]/40" />
        <Dialog.Content aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-[28px] bg-surface shadow-2xl outline-none md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[460px] md:rounded-none md:rounded-l-[28px]">
          <div className="flex justify-center pt-2.5 md:hidden"><span className="h-1 w-10 rounded-full bg-line-strong" /></div>
          <div className="flex items-center gap-3 px-6 pb-3 pt-4 md:pt-6">
            <Dialog.Title className="display mr-auto text-[30px]">{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="rounded-full p-2 hover:bg-sunken"><X className="size-5" /></Dialog.Close>
          </div>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const input = "min-h-11 w-full rounded-[14px] border border-line bg-surface px-3.5 text-base outline-none focus:border-ink md:text-sm";
function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-ink-3">{hint}</span>}
    </label>
  );
}
const Err = ({ msg }: { msg: string | null }) => (msg ? <p role="alert" className="rounded-[14px] bg-leave-bg px-3.5 py-2.5 text-sm font-medium text-leave">{msg}</p> : null);
const Footer = ({ pending, label, tone }: { pending: boolean; label: string; tone?: "danger" }) => (
  <div className="mt-2 flex items-center justify-end gap-2.5">
    <Dialog.Close asChild><Button type="button">Cancel</Button></Dialog.Close>
    <Button variant="primary" disabled={pending} className={cn("flex-1 md:flex-none", tone === "danger" && "bg-leave text-on-brand")}>{pending ? "Saving…" : label}</Button>
  </div>
);

function TlSelect({ tls, value, onChange }: { tls: PersonRow[]; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={input}>
      <option value="">No TL yet</option>
      {tls.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
  );
}

function AddForm({ tls, today, pending, error, onSubmit }: { tls: PersonRow[]; today: string; pending: boolean; error: string | null; onSubmit: (v: Parameters<typeof addPerson>[0]) => void }) {
  const [name, setName] = useState(""); const [team, setTeam] = useState<"ir" | "tl">("ir"); const [level, setLevel] = useState<string>("L1");
  const [tlId, setTlId] = useState<number | null>(null); const [joined, setJoined] = useState(today); const [sheet, setSheet] = useState("");
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ name, team, level: level as (typeof LEVELS)[number], tlId: team === "ir" ? tlId : null, joinedOn: joined || null, sheetName: sheet || null }); }}>
      <Field label="Full name"><input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} className={input} autoFocus /></Field>
      <Field label="Role">
        <div className="flex gap-2">
          {([["ir", "Associate"], ["tl", "Team lead"]] as const).map(([k, l]) => (
            <button type="button" key={k} aria-pressed={team === k} onClick={() => { setTeam(k); setLevel(k === "tl" ? "L4" : "L1"); }}
              className={cn("min-h-11 flex-1 rounded-[14px] border text-sm font-medium", team === k ? "border-ink bg-ink text-surface" : "border-line text-ink-2")}>{l}</button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Level"><select value={level} onChange={(e) => setLevel(e.target.value)} className={input}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></Field>
        <Field label="Joined (training start)"><input type="date" value={joined} onChange={(e) => setJoined(e.target.value)} className={input} /></Field>
      </div>
      {team === "ir" && <Field label="Reports to"><TlSelect tls={tls} value={tlId} onChange={setTlId} /></Field>}
      <Field label="Name in the roster sheet" hint="Only if the sheet spells it differently, so the morning sync finds them."><input value={sheet} onChange={(e) => setSheet(e.target.value)} className={input} /></Field>
      <Err msg={error} />
      <Footer pending={pending} label="Add person" />
    </form>
  );
}

function EditForm({ p, tls, pending, error, onSubmit }: { p: PersonRow; tls: PersonRow[]; pending: boolean; error: string | null; onSubmit: (v: Parameters<typeof editPerson>[0]) => void }) {
  const [level, setLevel] = useState(p.level ?? ""); const [tlId, setTlId] = useState<number | null>(p.tlId); const [joined, setJoined] = useState(p.joinedOn ?? "");
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ id: p.id, team: p.team, level: (level || null) as (typeof LEVELS)[number] | null, tlId: p.team === "ir" ? tlId : null, joinedOn: joined || null }); }}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Level"><select value={level} onChange={(e) => setLevel(e.target.value)} className={input}><option value="">None</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></Field>
        <Field label="Joined (training start)"><input type="date" value={joined} onChange={(e) => setJoined(e.target.value)} className={input} /></Field>
      </div>
      {p.team === "ir" && <Field label="Reports to"><TlSelect tls={tls} value={tlId} onChange={setTlId} /></Field>}
      <Err msg={error} />
      <Footer pending={pending} label="Save changes" />
    </form>
  );
}

function DisableForm({ p, today, pending, error, onSubmit }: { p: PersonRow; today: string; pending: boolean; error: string | null; onSubmit: (v: Parameters<typeof disablePerson>[0]) => void }) {
  const [kind, setKind] = useState<"left_company" | "moved_department">("left_company"); const [dept, setDept] = useState(""); const [on, setOn] = useState(today); const [note, setNote] = useState("");
  const blocker = disableBlocker(p);
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ id: p.id, kind, movedTo: kind === "moved_department" ? dept || null : null, effectiveOn: on, note: note || null }); }}>
      <Field label="What happened">
        <div className="flex flex-col gap-2">
          {([["left_company", "Left the company"], ["moved_department", "Moved to another department"]] as const).map(([k, l]) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}
              className={cn("min-h-11 rounded-[14px] border px-4 text-left text-sm font-medium", kind === k ? "border-ink bg-sunken" : "border-line text-ink-2")}>{l}</button>
          ))}
        </div>
      </Field>
      {kind === "moved_department" && (
        <Field label="Which department">
          <input list="departments" value={dept} onChange={(e) => setDept(e.target.value)} className={input} placeholder="Pick or type" required />
          <datalist id="departments">{DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist>
        </Field>
      )}
      <Field label="Last day on CX" hint="From this date they come off the roster and TL slots. Their past days stay in the analytics."><input type="date" value={on} onChange={(e) => setOn(e.target.value)} required className={input} /></Field>
      <Field label="Note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={input} /></Field>
      {blocker && <p className="rounded-[14px] bg-extra-bg px-3.5 py-2.5 text-sm font-medium text-extra">{blocker}</p>}
      <Err msg={error} />
      <Footer pending={pending || !!blocker} label="Turn off" tone="danger" />
    </form>
  );
}
