"use client";
// Side panel to change one person's day (status, shift, half, channels, note).

import * as Dialog from "@radix-ui/react-dialog";
import { Check, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { CHANNELS, CHANNEL_LABEL, STATUS_LABEL, TEAM_LABEL, isWorking, type Channel, type Half, type Shift, type Status } from "@/core/channels";
import { shortDate } from "@/core/dates";
import { Tag } from "@/core/ui/Tag";
import { Button } from "@/core/ui/Button";
import { cn } from "@/core/ui/cn";
import { SlideTrack } from "@/core/ui/SlideTrack";
import { saveOverride } from "../actions";
import type { RosterRow } from "../types";

const EDITABLE_STATUSES: Status[] = ["working", "half_day", "extra_day", "leave", "week_off", "sabbatical", "maternity"];

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <SlideTrack active={value} role="radiogroup" aria-label={label} className="flex gap-0.5 rounded-[10px] bg-sunken p-[3px]">
      {options.map((o) => (
        <button key={o.v} data-key={o.v} type="button" role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)}
          className={cn("relative z-10 min-h-9 flex-1 rounded-lg px-2 text-[13px] transition-colors active:scale-[0.98]", value === o.v ? "font-semibold" : "font-medium text-ink-2 hover:text-ink")}>
          {o.l}
        </button>
      ))}
    </SlideTrack>
  );
}

export function OverridePanel({ row, onClose }: { row: RosterRow | null; onClose: () => void }) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [status, setStatus] = useState<Status>("working");
  const [shift, setShift] = useState<Shift>("standard");
  const [half, setHalf] = useState<Half>("full");
  const [late, setLate] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!row) return;
    setChannels(row.channels);
    setStatus(row.status);
    setShift(row.shift);
    setHalf(row.availability);
    setLate(row.isLate);
    setNote(row.note ?? "");
    setError(null);
  }, [row]);

  const takesChannels = row && (row.team === "ir" || row.team === "tl") && isWorking(status);
  const toggle = (c: Channel) => setChannels((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));

  function save() {
    if (!row) return;
    setError(null);
    start(async () => {
      const r = await saveOverride({
        entryId: row.entryId,
        channels: takesChannels ? channels : [],
        status,
        shift,
        availability: status === "half_day" ? half : "full",
        isLate: late,
        note: note || null,
      });
      if (r.ok) onClose();
      else setError(r.error);
    });
  }

  return (
    <Dialog.Root open={!!row} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#0f1a16]/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            "fixed z-50 flex flex-col bg-surface shadow-2xl outline-none",
            "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[20px]",
            "md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[440px] md:rounded-none",
          )}
        >
          {row && (
            <>
              <div className="flex justify-center pt-2.5 md:hidden"><span className="h-1 w-10 rounded bg-line-strong" /></div>
              <div className="flex items-center gap-3 border-b border-line px-5 pb-4 pt-3 md:px-6 md:pt-5">
                <div className="mr-auto">
                  <Dialog.Title className="text-lg font-bold">{row.name}</Dialog.Title>
                  <p className="text-xs text-ink-3">{shortDate(row.date)} · {TEAM_LABEL[row.team]}{row.tlName ? ` · Team ${row.tlName}` : ""}</p>
                </div>
                {row.source === "app" && <Tag kind="edited">Edited{row.updatedBy ? ` by ${row.updatedBy}` : ""}</Tag>}
                <Dialog.Close aria-label="Close" className="rounded-md p-1.5 hover:bg-sunken"><X className="size-5" /></Dialog.Close>
              </div>

              <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 md:px-6">
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-2">Status</span>
                  <div className="flex flex-wrap gap-2">
                    {EDITABLE_STATUSES.map((s) => (
                      <button key={s} type="button" onClick={() => setStatus(s)} aria-pressed={status === s}
                        className={cn("min-h-9 rounded-lg border px-3 text-[13px] font-medium",
                          status === s ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line text-ink-2")}>
                        {STATUS_LABEL[s]}
                      </button>
                    ))}
                  </div>
                </div>

                {status === "half_day" && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-ink-2">Available in</span>
                    <Segmented label="Available half" value={half} onChange={setHalf}
                      options={[{ v: "first_half", l: "1st half" }, { v: "second_half", l: "2nd half" }, { v: "full", l: "Not sure" }]} />
                  </div>
                )}

                {(row.team === "ir" || row.team === "tl") && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-ink-2">
                      {row.team === "tl" ? "Supervising" : "Channels"}
                      {!takesChannels && <span className="font-normal text-ink-3"> · none on a non working day</span>}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {CHANNELS.map((c) => {
                        const blocked = row.team === "ir" && c === "calls" && !row.isCallingTeam;
                        const on = channels.includes(c);
                        return (
                          <button key={c} type="button" disabled={!takesChannels || blocked} onClick={() => toggle(c)} aria-pressed={on}
                            title={blocked ? "Only calling team IRs take calls" : undefined}
                            className={cn("flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium disabled:opacity-40",
                              on ? "border-brand-600 bg-brand-50 text-brand-700" : "border-line text-ink-2")}>
                            {on && <Check className="size-4 text-brand-600" />}
                            {CHANNEL_LABEL[c]}
                          </button>
                        );
                      })}
                    </div>
                    {row.team === "ir" && !row.isCallingTeam && <p className="text-[11px] text-ink-3">Not on the calling team, so Calls is off.</p>}
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-2">Shift</span>
                  <Segmented label="Shift" value={shift} onChange={setShift}
                    options={[{ v: "standard", l: "10 AM to 7 PM" }, { v: "12_to_9", l: "12 PM to 9 PM" }]} />
                </div>

                <label className="flex items-center gap-3">
                  <span className="mr-auto">
                    <span className="block text-sm font-medium">Marked late</span>
                    <span className="block text-xs text-ink-3">Shows a Late tag on the board</span>
                  </span>
                  <input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} className="peer sr-only" />
                  <span className="relative h-6 w-10 rounded-full bg-line-strong transition-colors duration-200 peer-checked:bg-brand-600 peer-focus-visible:outline-2 peer-focus-visible:outline-brand-600 after:absolute after:left-[3px] after:top-[3px] after:size-[18px] after:rounded-full after:bg-surface after:shadow-sm after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.3,1.2,0.4,1)] peer-checked:after:translate-x-4 motion-reduce:after:transition-none" />
                </label>

                <label className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-2">Note (optional)</span>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={300}
                    placeholder="Why the change, for the other TLs"
                    className="rounded-[10px] border border-line bg-surface px-3 py-2.5 text-base outline-none focus:border-brand-600 md:text-sm" />
                </label>

                <p className="text-[11px] text-ink-3">Changes last until the 9:40 AM sync rewrites this day from the sheet.</p>
              </div>

              {error && <p role="alert" className="mx-5 mb-2 rounded-lg bg-leave-bg px-3 py-2 text-sm font-medium text-leave md:mx-6">{error}</p>}
              <div className="flex items-center justify-end gap-2.5 border-t border-line px-5 py-4 pb-[max(env(safe-area-inset-bottom),16px)] md:px-6">
                <Dialog.Close asChild><Button variant="secondary">Cancel</Button></Dialog.Close>
                <Button variant="primary" onClick={save} disabled={pending} className="flex-1 md:flex-none">{pending ? "Saving…" : "Save changes"}</Button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
