"use client";
// Side panel to change one person's day (status, shift, half, channels, note).

import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Check } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { CHANNELS, CHANNEL_LABEL, STATUS_LABEL, TEAM_LABEL, isWorking, type Channel, type Half, type Shift, type Status } from "@/core/channels";
import { shortDate } from "@/core/dates";
import { Tag } from "@/core/ui/Tag";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { KeepWhileClosing } from "@/core/ui/SidePanel";
import { Segmented } from "@/core/ui/Segmented";
import { saveOverride } from "../actions";
import type { RosterRow } from "../types";

const EDITABLE_STATUSES: Status[] = ["working", "half_day", "extra_day", "leave", "week_off", "sabbatical", "maternity"];

function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return <Segmented fill square label={label} value={value} onChange={(v) => onChange(v as T)} items={options.map((o) => ({ value: o.v, label: o.l }))} />;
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

  function save() {
    if (!row) return;
    setError(null);
    start(async () => {
      const r = await saveOverride({
        entryId: row.entryId,
        channels: takesChannels ? channels : [],
        status,
        shift,
        availability: status === "half_day" || status === "extra_day" ? half : "full",
        isLate: late,
        note: note || null,
      });
      if (r.ok) onClose();
      else setError(r.error);
    });
  }

  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
        <SheetContent aria-describedby={undefined}>
          <KeepWhileClosing open={!!row}>{row && (
            <>
              <div className="flex items-center gap-3 border-b border-line py-4 pr-16 pl-5 md:pl-6">
                <div className="mr-auto">
                  <SheetTitle className="text-lg font-bold">{row.name}</SheetTitle>
                  <p className="text-xs text-ink-3">{shortDate(row.date)} · {TEAM_LABEL[row.team]}{row.tlName ? ` · Team ${row.tlName}` : ""}</p>
                </div>
                {row.source === "app" && <Tag kind="edited">Edited{row.updatedBy ? ` by ${row.updatedBy}` : ""}</Tag>}
              </div>

              <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5 md:px-6">
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-2">Status</span>
                  <ToggleGroup type="single" variant="outline" spacing={2} aria-label="Status" value={status} onValueChange={(v) => v && setStatus(v as Status)} className="flex-wrap">
                    {EDITABLE_STATUSES.map((s) => <ToggleGroupItem key={s} value={s}>{STATUS_LABEL[s]}</ToggleGroupItem>)}
                  </ToggleGroup>
                </div>

                {(status === "half_day" || status === "extra_day") && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-ink-2">Available in</span>
                    <Choice label="Available half" value={half} onChange={setHalf}
                      options={[{ v: "first_half", l: "1st half" }, { v: "second_half", l: "2nd half" }, { v: "full", l: status === "extra_day" ? "Full day" : "Not sure" }]} />
                  </div>
                )}

                {(row.team === "ir" || row.team === "tl") && (
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-ink-2">
                      {row.team === "tl" ? "Supervising" : "Channels"}
                      {!takesChannels && <span className="font-normal text-ink-3"> · none on a non working day</span>}
                    </span>
                    <ToggleGroup type="multiple" variant="outline" size="lg" spacing={2} aria-label={row.team === "tl" ? "Supervising" : "Channels"} disabled={!takesChannels}
                      value={channels} onValueChange={(v) => setChannels(v as Channel[])} className="flex-wrap">
                      {CHANNELS.map((c) => (
                        <ToggleGroupItem key={c} value={c} disabled={row.team === "ir" && c === "calls" && !row.isCallingTeam}>
                          {channels.includes(c) && <Check className="text-brand-600" />}{CHANNEL_LABEL[c]}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                    {row.team === "ir" && !row.isCallingTeam && <p className="text-[11px] text-ink-3">Not on the calling team, so Calls is off.</p>}
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-2">Shift</span>
                  <Choice label="Shift" value={shift} onChange={setShift}
                    options={[{ v: "standard", l: "10 AM to 7 PM" }, { v: "12_to_9", l: "12 PM to 9 PM" }]} />
                </div>

                <label className="flex items-center gap-3">
                  <span className="mr-auto">
                    <span className="block text-sm font-medium">Marked late</span>
                    <span className="block text-xs text-ink-3">Shows a Late tag on the board</span>
                  </span>
                  <Switch checked={late} onCheckedChange={setLate} />
                </label>

                <label className="flex flex-col gap-2">
                  <span className="text-xs font-semibold text-ink-2">Note (optional)</span>
                  <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={300}
                    placeholder="Why the change, for the other TLs" />
                </label>

                <p className="text-[11px] text-ink-3">Your change is kept. The sheet sync does not overwrite rows edited here.</p>
              </div>

              {error && <Alert variant="destructive" className="mx-5 mb-2 w-auto md:mx-6">{error}</Alert>}
              <div className="flex items-center justify-end gap-2.5 border-t border-line px-5 py-4 pb-[max(env(safe-area-inset-bottom),16px)] md:px-6">
                <SheetClose asChild><Button variant="outline">Cancel</Button></SheetClose>
                <Button onClick={save} disabled={pending} className="flex-1 md:flex-none">{pending ? "Saving…" : "Save changes"}</Button>
              </div>
            </>
          )}</KeepWhileClosing>
        </SheetContent>
    </Sheet>
  );
}
