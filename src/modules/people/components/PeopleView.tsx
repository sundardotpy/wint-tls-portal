"use client";
// The Current CX list by team, with tenure and the add, edit and turn-off dialogs.

import { useMemo, useState, useTransition } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Plus, Search, X } from "lucide-react";
import { Avatar } from "@/core/ui/Avatar";
import { Button } from "@/core/ui/Button";
import { LevelTag, Tag } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import { addPerson, disablePerson, editPerson, enablePerson, setTrained, type ActionResult } from "../actions";
import { Select } from "@/core/ui/Select";
import { SlideTrack } from "@/core/ui/SlideTrack";
import { DEPARTMENTS, LEVELS, TEAM_NAME, TRAINED_TASKS, type PersonRow, type TrainedTask } from "../types";
import { CHANNEL_SHORT } from "@/core/channels";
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

type Modal = { kind: "add" } | { kind: "edit"; p: PersonRow } | null;

export function PeopleView({ people, today }: { people: PersonRow[]; today: string }) {
  const [mode, setMode] = useState<"team" | "trained">("team");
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
        <SlideTrack active={mode} pill="rounded-full" className="flex gap-1 rounded-full bg-sunken p-1" role="tablist">
          {([["team", "Team"], ["trained", "Tasks Trained"]] as const).map(([k, l]) => (
            <button key={k} data-key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)}
              className={cn("relative z-10 rounded-full px-4 py-1.5 text-sm transition-colors active:scale-[0.98]", mode === k ? "font-semibold" : "font-medium text-ink-2 hover:text-ink")}>{l}</button>
          ))}
        </SlideTrack>
        {mode === "team" && (
          <Select aria-label="Show" size="sm" value={tab} onChange={(v) => setTab(v as "active" | "inactive")} className="w-44"
            options={[{ value: "active", label: `Active · ${active.length}` }, { value: "inactive", label: `Inactive · ${inactive.length}` }]} />
        )}
        <label className="relative block w-full sm:ml-auto sm:w-72">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" aria-label="Search by name"
            className="min-h-11 w-full rounded-[16px] border border-line bg-surface pl-10 pr-3 text-base outline-none focus:border-ink sm:text-sm" />
        </label>
      </div>

      {mode === "trained" && <TrainedView people={active.filter((p) => p.team === "ir")} q={q.trim().toLowerCase()} />}
      {mode === "team" && groups.length === 0 && <p className="rounded-[14px] bg-sunken px-4 py-8 text-center text-sm text-ink-2">{q ? `No one called “${q}”.` : tab === "inactive" ? "Nobody has been turned off." : "No active people."}</p>}
      <div className="flex flex-col gap-5">
        {mode === "team" && groups.map(([title, rows]) => (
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

      <Sheet open={!!modal} onClose={() => setModal(null)} title={modal?.kind === "add" ? "Add a person" : modal?.kind === "edit" ? `Edit ${modal.p.name}` : ""}>
        {modal?.kind === "add" && <AddForm tls={tls} today={today} pending={pending} error={error} onSubmit={(v) => run(() => addPerson(v))} />}
        {modal?.kind === "edit" && <EditForm p={modal.p} today={today} tls={tls.filter((t) => t.id !== modal.p.id)} pending={pending} error={error} onSubmit={(v, off) => run(async () => { const r = await editPerson(v); return r.ok && off ? disablePerson(off) : r; })} />}
      </Sheet>
    </div>
  );
}

/** Associates by pod, each with one labelled chip per task: filled means trained. Saves on click; a failed save puts the chips back. */
function TrainedView({ people, q }: { people: PersonRow[]; q: string }) {
  const [on, setOn] = useState<Set<string>>(() => new Set(people.flatMap((p) => p.trained.map((t) => `${p.id}:${t}`))));
  const [error, setError] = useState<string | null>(null);
  const key = (id: number, t: TrainedTask) => `${id}:${t}`;
  const apply = (ids: number[], t: TrainedTask, value: boolean) => setOn((cur) => { const n = new Set(cur); for (const id of ids) { if (value) n.add(key(id, t)); else n.delete(key(id, t)); } return n; });
  const set = (ids: number[], t: TrainedTask, value: boolean) => {
    const before = ids.filter((id) => on.has(key(id, t)));
    setError(null); apply(ids, t, value);
    void setTrained(ids, t, value).then((r) => { if (!r.ok) { apply(ids, t, false); apply(before, t, true); setError(r.error); } });
  };
  const pods = [...Map.groupBy(people.filter((p) => p.name.toLowerCase().includes(q)), (p) => (p.tlName ? `Team ${p.tlName}` : "No TL assigned"))];
  const chip = "min-h-9 rounded-full border px-3.5 text-[13px] font-medium transition-colors active:scale-[0.97]";
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <p className="px-1 text-[13px] text-ink-2">Tap a task to mark an associate as trained on it. Work distribution only compares people trained on a task, so keep this up to date.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TRAINED_TASKS.map((t) => (
          <div key={t} className="rounded-[18px] border border-line bg-surface px-4 py-3">
            <p className="text-[22px] font-light leading-7">{people.filter((p) => on.has(key(p.id, t))).length}<span className="text-[14px] text-ink-3"> of {people.length}</span></p>
            <p className="text-[12px] text-ink-2">trained on {CHANNEL_SHORT[t]}</p>
          </div>
        ))}
      </div>
      {error && <Err msg={error} />}
      {pods.length === 0 && <p className="rounded-[14px] bg-sunken px-4 py-8 text-center text-sm text-ink-2">No associates found.</p>}
      {pods.map(([title, rows]) => {
        const ids = rows.map((p) => p.id);
        return (
          <section key={title}>
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
              <h2 className="mr-auto text-[12px] font-semibold text-ink-2">{title} · {rows.length}</h2>
              <span className="text-[11px] text-ink-3">Everyone:</span>
              {TRAINED_TASKS.map((t) => {
                const all = ids.every((id) => on.has(key(id, t)));
                return (
                  <button key={t} type="button" onClick={() => set(ids, t, !all)} title={all ? `Clear ${CHANNEL_SHORT[t]} for all ${ids.length}` : `Mark all ${ids.length} as trained on ${CHANNEL_SHORT[t]}`}
                    className={cn("text-[12px] font-semibold underline-offset-2 hover:underline", all ? "text-brand-600" : "text-ink-2")}>{all ? "✓ " : ""}{CHANNEL_SHORT[t]}</button>
                );
              })}
            </div>
            <ul className="overflow-hidden rounded-[20px] border border-line bg-surface">
              {rows.map((p) => {
                const n = TRAINED_TASKS.filter((t) => on.has(key(p.id, t))).length;
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-3 first:border-0">
                    <Avatar name={p.name} src={p.avatarUrl} size={34} />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-[14px] font-semibold">{p.name}</p>
                      <p className={cn("text-[12px]", n ? "text-ink-2" : "text-extra")}>{n ? `Trained on ${n} of ${TRAINED_TASKS.length} tasks` : "Not trained on any task yet"}</p>
                    </div>
                    <div role="group" aria-label={`Tasks ${p.name} is trained on`} className="flex flex-wrap gap-1.5">
                      {TRAINED_TASKS.map((t) => {
                        const trained = on.has(key(p.id, t));
                        return (
                          <button key={t} type="button" aria-pressed={trained} onClick={() => set([p.id], t, !trained)}
                            className={cn(chip, trained ? "border-brand-600 bg-brand-600 text-on-brand" : "border-line text-ink-2 hover:bg-sunken")}>{trained ? "✓ " : ""}{CHANNEL_SHORT[t]}</button>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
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
const Footer = ({ pending, blocked, label, tone }: { pending: boolean; blocked?: boolean; label: string; tone?: "danger" }) => (
  <div className="mt-2 flex items-center justify-end gap-2.5">
    <Dialog.Close asChild><Button type="button">Cancel</Button></Dialog.Close>
    <Button variant="primary" disabled={pending || blocked} className={cn("flex-1 md:flex-none", tone === "danger" && "bg-leave text-on-brand")}>{pending ? "Saving…" : label}</Button>
  </div>
);

function TlSelect({ tls, value, onChange }: { tls: PersonRow[]; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <Select aria-label="Reports to" size="sm" value={value === null ? "" : String(value)} onChange={(v) => onChange(v ? Number(v) : null)}
      options={[{ value: "", label: "No TL yet" }, ...tls.map((t) => ({ value: String(t.id), label: t.name }))]} />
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
        <Field label="Level"><Select aria-label="Level" size="sm" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: l }))} /></Field>
        <Field label="Joined (training start)"><input type="date" value={joined} onChange={(e) => setJoined(e.target.value)} className={input} /></Field>
      </div>
      {team === "ir" && <Field label="Reports to"><TlSelect tls={tls} value={tlId} onChange={setTlId} /></Field>}
      <Field label="Name in the roster sheet" hint="Only if the sheet spells it differently, so the morning sync finds them."><input value={sheet} onChange={(e) => setSheet(e.target.value)} className={input} /></Field>
      <Err msg={error} />
      <Footer pending={pending} label="Add person" />
    </form>
  );
}

function EditForm({ p, today, tls, pending, error, onSubmit }: { p: PersonRow; today: string; tls: PersonRow[]; pending: boolean; error: string | null; onSubmit: (v: Parameters<typeof editPerson>[0], off: Parameters<typeof disablePerson>[0] | null) => void }) {
  const [level, setLevel] = useState(p.level ?? ""); const [tlId, setTlId] = useState<number | null>(p.tlId); const [joined, setJoined] = useState(p.joinedOn ?? "");
  // One status field replaces the old "Turn off" button: Active, Left company, or Moved to a department.
  const [status, setStatus] = useState("active"); const [on, setOn] = useState(today); const [note, setNote] = useState("");
  const off = status !== "active";
  const blocker = off ? disableBlocker(p) : null;
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault();
      const kind = status === "left" ? "left_company" : "moved_department";
      onSubmit(
        { id: p.id, team: p.team, level: (level || null) as (typeof LEVELS)[number] | null, tlId: p.team === "ir" ? tlId : null, joinedOn: joined || null },
        off ? { id: p.id, kind, movedTo: kind === "moved_department" ? status.slice(3) : null, effectiveOn: on, note: note || null } : null,
      );
    }}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Level"><Select aria-label="Level" size="sm" value={level} onChange={setLevel} options={[{ value: "", label: "None" }, ...LEVELS.map((l) => ({ value: l, label: l }))]} /></Field>
        <Field label="Joined (training start)"><input type="date" value={joined} onChange={(e) => setJoined(e.target.value)} className={input} /></Field>
      </div>
      {p.team === "ir" && <Field label="Reports to"><TlSelect tls={tls} value={tlId} onChange={setTlId} /></Field>}
      <Field label="Status">
        <Select aria-label="Status" value={status} onChange={setStatus}
          options={[{ value: "active", label: "Active" }, { value: "left", label: "Left company" }, ...DEPARTMENTS.map((d) => ({ value: `to:${d}`, label: `Moved to ${d}` }))]} />
      </Field>
      {off && (
        <>
          <Field label="Last day on CX" hint="From this date they come off the roster and TL slots. Their past days stay in the analytics."><input type="date" value={on} onChange={(e) => setOn(e.target.value)} required className={input} /></Field>
          <Field label="Note (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={input} /></Field>
        </>
      )}
      {blocker && <p className="rounded-[14px] bg-extra-bg px-3.5 py-2.5 text-sm font-medium text-extra">{blocker}</p>}
      <Err msg={error} />
      <Footer pending={pending} blocked={!!blocker} label={off ? (status === "left" ? "Save and mark as left" : "Save and mark as moved") : "Save changes"} tone={off ? "danger" : undefined} />
    </form>
  );
}
