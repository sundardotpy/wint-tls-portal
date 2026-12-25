"use client";
// The Current CX list by team, with tenure and the add, edit and turn-off dialogs.

import { Alert } from "@/components/ui/alert";
import { PageHead } from "@/core/shell/PageHead";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Toggle } from "@/components/ui/toggle";
import { Hint } from "@/core/ui/Hint";
import { Stat } from "@/core/ui/Stat";
import { useMemo, useState, useTransition } from "react";
import { SheetClose } from "@/components/ui/sheet";
import { Plus } from "lucide-react";
import { Avatar } from "@/core/ui/Avatar";
import { Button } from "@/components/ui/button";
import { SidePanel } from "@/core/ui/SidePanel";
import { LevelTag, Tag } from "@/core/ui/Tag";
import { cn } from "cn";
import { addPerson, disablePerson, editPerson, enablePerson, setTrained, type ActionResult } from "../actions";
import { OptionSelect } from "@/core/ui/OptionSelect";
import { Segmented } from "@/core/ui/Segmented";
import { DEPARTMENTS, LEVELS, TEAM_NAME, TRAINED_TASKS, type PersonRow, type TrainedTask } from "../types";
import { CHANNEL_SHORT } from "@/core/channels";
import { disableBlocker } from "../validate";
import { PodsEditor } from "./PodsEditor";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/core/ui/SearchInput";
import type { Suggestions } from "@/modules/roster/sheet/people-check";
import type { PeopleChange } from "@/modules/roster/sheet/teams";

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

type Modal = { kind: "add" } | { kind: "edit"; p: PersonRow; change?: PeopleChange } | null;

const why = (c: PeopleChange) => c.kind === "gone" ? `Not on the sheet any more. Last there on ${fmtDate(c.lastOn)}.` : c.kind === "moved" ? `Now in Team ${c.tl} on the sheet.` : "On the sheet, but not in any TL’s team.";

/** canManage: a Senior TL (or the admin area is unlocked), who also gets the TLs & channels view. */
export function PeopleView({ people, today, canManage, changes }: { people: PersonRow[]; today: string; canManage?: boolean; changes?: Suggestions | null }) {
  const [mode, setMode] = useState<"team" | "trained" | "pods">("team");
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
    <>
      <PageHead title="Current CX">
        <Button onClick={() => { setError(null); setModal({ kind: "add" }); }}><Plus className="size-4" />Add a person</Button>
      </PageHead>
      <div className="px-4 pb-10 pt-5 md:px-6">

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[[active.filter((p) => p.team === "ir").length, "Associates"], [tls.length, "Team leads"], [recentJoins, "Joined in 30 days"], [recentExits, "Left or moved in 90 days"]].map(([v, l]) => (
          <Stat key={l} value={v} label={l as string} />
        ))}
      </div>

      {changes && (
        <section className="mb-5">
          <h2 className="px-1 text-[13px] font-semibold">Suggested updates · {changes.items.length}</h2>
          <p className="mb-2 px-1 text-[12px] text-ink-2">From the roster sheet, checked on {fmtDate(changes.day)}. Nothing changes until you save an edit.</p>
          <Card asChild className="gap-0 overflow-hidden py-0"><ul>
            {changes.items.map((c) => {
              const p = active.find((x) => x.id === c.id);
              return p && (
                <li key={`${c.kind}${c.id}`} className="flex items-center gap-3 border-t border-line px-4 py-3 first:border-0">
                  <Avatar name={p.name} src={p.avatarUrl} size={34} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold">{p.name}</p>
                    <p className="text-[12px] text-ink-2">{p.tlName ? `Team ${p.tlName} here. ` : ""}{why(c)}</p>
                  </div>
                  <Button variant="outline" size="sm" aria-label={`Edit ${p.name}`} onClick={() => { setError(null); setModal({ kind: "edit", p, change: c }); }}>Edit</Button>
                </li>
              );
            })}
            {changes.unknown.length > 0 && <li className="border-t border-line px-4 py-3 text-[12px] text-ink-2">On the sheet but matching nobody here: {changes.unknown.join(", ")}. If one of them is a new spelling of someone above, do not mark that person as left.</li>}
          </ul></Card>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented label="Current CX view" value={mode} onChange={(v) => setMode(v as typeof mode)}
          items={[{ value: "team", label: "Team" }, { value: "trained", label: "Tasks Trained" }, ...(canManage ? [{ value: "pods", label: "TLs & channels" }] : [])]} />
        {mode === "team" && (
          <OptionSelect aria-label="Show" size="sm" value={tab} onChange={(v) => setTab(v as "active" | "inactive")} className="w-44"
            options={[{ value: "active", label: `Active · ${active.length}` }, { value: "inactive", label: `Inactive · ${inactive.length}` }]} />
        )}
        <SearchInput value={q} onChange={setQ} label="Search by name" className="w-full sm:ml-auto sm:w-72" />
      </div>

      {mode === "trained" && <TrainedView people={active.filter((p) => p.team === "ir")} q={q.trim().toLowerCase()} />}
      {mode === "pods" && <PodsEditor people={people} q={q.trim().toLowerCase()} />}
      {mode === "team" && groups.length === 0 && <Empty>{q ? `No one called “${q}”.` : tab === "inactive" ? "Nobody has been turned off." : "No active people."}</Empty>}
      <div className="flex flex-col gap-5">
        {mode === "team" && groups.map(([title, rows]) => (
          <section key={title}>
            <h2 className="mb-2 px-1 text-[12px] font-semibold text-ink-2">{title} · {rows.length}</h2>
            <Card asChild className="gap-0 overflow-hidden py-0"><ul>
              {rows.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-3 first:border-0">
                  <Avatar name={p.name} src={p.avatarUrl} size={38} strong={p.team === "tl"} />
                  <div className="min-w-0 flex-1 basis-44">
                    <p className="flex items-center gap-1.5">
                      <span className="truncate text-[14px] font-semibold">{p.name}</span>
                      <LevelTag level={p.level} />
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
                        <Button variant="outline" size="sm" onClick={() => { setError(null); setModal({ kind: "edit", p }); }}>Edit</Button>
                      </>
                    ) : (
                      <Button variant="outline" disabled={pending} onClick={() => run(() => enablePerson(p.id))} size="sm">Turn back on</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul></Card>
          </section>
        ))}
      </div>

      <SidePanel open={!!modal} onClose={() => setModal(null)} title={modal?.kind === "add" ? "Add a person" : modal?.kind === "edit" ? `Edit ${modal.p.name}` : ""}>
        {modal?.kind === "add" && <AddForm tls={tls} today={today} pending={pending} error={error} onSubmit={(v) => run(() => addPerson(v))} />}
        {modal?.kind === "edit" && <EditForm p={modal.p} change={modal.change} today={today} tls={tls.filter((t) => t.id !== modal.p.id)} pending={pending} error={error} onSubmit={(v, off) => run(async () => { const r = await editPerson(v); return r.ok && off ? disablePerson(off) : r; })} />}
      </SidePanel>
      </div>
    </>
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
  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TRAINED_TASKS.map((t) => (
          <Stat key={t} label={`Trained on ${CHANNEL_SHORT[t]}`} value={<>{people.filter((p) => on.has(key(p.id, t))).length}<span className="text-[14px] text-ink-3"> of {people.length}</span></>} />
        ))}
      </div>
      {error && <Err msg={error} />}
      {pods.length === 0 && <Empty>No associates found.</Empty>}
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
                  <Hint key={t} text={all ? `Clear ${CHANNEL_SHORT[t]} for all ${ids.length}` : `Mark all ${ids.length} as trained on ${CHANNEL_SHORT[t]}`}>
                    <Button type="button" variant="link" onClick={() => set(ids, t, !all)} className={cn("text-xs", !all && "text-ink-2")}>{all ? "✓ " : ""}{CHANNEL_SHORT[t]}</Button>
                  </Hint>
                );
              })}
            </div>
            <Card asChild className="gap-0 overflow-hidden py-0"><ul>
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
                          <Toggle key={t} variant="chip" pressed={trained} onPressedChange={(v) => set([p.id], t, v)} className="data-[state=on]:border-brand-600 data-[state=on]:bg-brand-600 data-[state=on]:text-on-brand">{trained ? "✓ " : ""}{CHANNEL_SHORT[t]}</Toggle>
                        );
                      })}
                    </div>
                  </li>
                );
              })}
            </ul></Card>
          </section>
        );
      })}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-ink-2">{label}</span>
      {children}
      {hint && <span className="text-[11px] text-ink-3">{hint}</span>}
    </label>
  );
}
const Err = ({ msg }: { msg: string | null }) => (msg ? <Alert variant="destructive">{msg}</Alert> : null);
const Footer = ({ pending, blocked, label, tone }: { pending: boolean; blocked?: boolean; label: string; tone?: "danger" }) => (
  <div className="mt-2 flex items-center justify-end gap-2.5">
    <SheetClose asChild><Button variant="outline" type="button">Cancel</Button></SheetClose>
    <Button disabled={pending || blocked} variant={tone === "danger" ? "destructive" : "default"} className="flex-1 md:flex-none">{pending ? "Saving…" : label}</Button>
  </div>
);

function TlSelect({ tls, value, onChange }: { tls: PersonRow[]; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <OptionSelect aria-label="Reports to" size="sm" value={value === null ? "" : String(value)} onChange={(v) => onChange(v ? Number(v) : null)}
      options={[{ value: "", label: "No TL yet" }, ...tls.map((t) => ({ value: String(t.id), label: t.name }))]} />
  );
}

function AddForm({ tls, today, pending, error, onSubmit }: { tls: PersonRow[]; today: string; pending: boolean; error: string | null; onSubmit: (v: Parameters<typeof addPerson>[0]) => void }) {
  const [name, setName] = useState(""); const [team, setTeam] = useState<"ir" | "tl">("ir"); const [level, setLevel] = useState<string>("L1");
  const [tlId, setTlId] = useState<number | null>(null); const [joined, setJoined] = useState(today); const [sheet, setSheet] = useState("");
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); onSubmit({ name, team, level: level as (typeof LEVELS)[number], tlId: team === "ir" ? tlId : null, joinedOn: joined || null, sheetName: sheet || null }); }}>
      <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} autoFocus /></Field>
      <Field label="Role">
        <Segmented fill square label="Role" value={team} onChange={(v) => { setTeam(v as "ir" | "tl"); setLevel(v === "tl" ? "L4" : "L1"); }}
          items={[{ value: "ir", label: "Associate" }, { value: "tl", label: "Team lead" }]} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Level"><OptionSelect aria-label="Level" size="sm" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, label: l }))} /></Field>
        <Field label="Joined (training start)"><Input type="date" value={joined} onChange={(e) => setJoined(e.target.value)} /></Field>
      </div>
      {team === "ir" && <Field label="Reports to"><TlSelect tls={tls} value={tlId} onChange={setTlId} /></Field>}
      <Field label="Name in the roster sheet" hint="Only if the sheet spells it differently, so the morning sync finds them."><Input value={sheet} onChange={(e) => setSheet(e.target.value)} /></Field>
      <Err msg={error} />
      <Footer pending={pending} label="Add person" />
    </form>
  );
}

function EditForm({ p, change, today, tls, pending, error, onSubmit }: { p: PersonRow; change?: PeopleChange; today: string; tls: PersonRow[]; pending: boolean; error: string | null; onSubmit: (v: Parameters<typeof editPerson>[0], off: Parameters<typeof disablePerson>[0] | null) => void }) {
  const [level, setLevel] = useState(p.level ?? ""); const [tlId, setTlId] = useState<number | null>(change?.kind === "moved" ? change.tlId : p.tlId); const [joined, setJoined] = useState(p.joinedOn ?? "");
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
      {change && <Alert role="status">{why(change)} {change.kind === "gone" ? "If they left or moved department, set the status below." : change.kind === "moved" ? "The new TL is filled in below; save to confirm." : "Pick their new TL, or set the status if they moved."}</Alert>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Level"><OptionSelect aria-label="Level" size="sm" value={level} onChange={setLevel} options={[{ value: "", label: "None" }, ...LEVELS.map((l) => ({ value: l, label: l }))]} /></Field>
        <Field label="Joined (training start)"><Input type="date" value={joined} onChange={(e) => setJoined(e.target.value)} /></Field>
      </div>
      {p.team === "ir" && <Field label="Reports to"><TlSelect tls={tls} value={tlId} onChange={setTlId} /></Field>}
      <Field label="Status">
        <OptionSelect aria-label="Status" value={status} onChange={setStatus}
          options={[{ value: "active", label: "Active" }, { value: "left", label: "Left company" }, ...DEPARTMENTS.map((d) => ({ value: `to:${d}`, label: `Moved to ${d}` }))]} />
      </Field>
      {off && (
        <>
          <Field label="Last day on CX" hint="From this date they come off the roster and TL slots. Their past days stay in the analytics."><Input type="date" value={on} onChange={(e) => setOn(e.target.value)} required /></Field>
          <Field label="Note (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
        </>
      )}
      {blocker && <Alert role="status" variant="warning">{blocker}</Alert>}
      <Err msg={error} />
      <Footer pending={pending} blocked={!!blocker} label={off ? (status === "left" ? "Save and mark as left" : "Save and mark as moved") : "Save changes"} tone={off ? "danger" : undefined} />
    </form>
  );
}
