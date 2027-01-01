"use client";
// Sync today in one click, or preview one week from the roster sheet and write exactly what was previewed.
import { Alert } from "@/components/ui/alert";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { previewRoster, syncToday, writeRoster, type RosterPreview, type RosterWrite } from "../sheet/actions";
import { Input } from "@/components/ui/input";
import { ConfirmButton } from "@/core/ui/ConfirmButton";

export function RosterSync({ start: initial }: { start: string }) {
  const [date, setDate] = useState(initial);
  const [preview, setPreview] = useState<RosterPreview | null>(null);
  const [written, setWritten] = useState<RosterWrite | null>(null);
  const [pending, start] = useTransition();
  const ok = preview?.ok ? preview : null;

  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <Button className="self-start" disabled={pending}
        onClick={() => start(async () => { setPreview(null); setWritten(null); setWritten(await syncToday()); })}>Sync today</Button>
      <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-ink-2">Or a whole week: any day in it</span>
          <Input type="date" value={date} onChange={(e) => { setDate(e.target.value); setPreview(null); setWritten(null); }} />
        </label>
        <Button variant="outline" disabled={pending || !date} onClick={() => start(async () => { setPreview(null); setWritten(null); setPreview(await previewRoster(date)); })}>Preview week</Button>
        {ok && !written?.ok && (
          <ConfirmButton disabled={pending} title="Replace these days' roster rows with the sheet?" detail="Rows edited in the portal are kept." action="Write to the roster"
            onConfirm={() => start(async () => setWritten(await writeRoster(date, ok.hash)))}>Write to the roster</ConfirmButton>
        )}
      </div>
      {pending && <p className="text-ink-2">Reading the sheet. This can take a minute…</p>}
      {preview && !preview.ok && <Alert variant="destructive">{preview.message}</Alert>}
      {written && <p role="status" className={written.ok ? "text-brand-700" : "text-leave"}>{written.message}</p>}
      {ok && !pending && (
        <>
          {ok.aiNote && <Alert variant="destructive">{ok.aiNote}</Alert>}
          <ul>
            {ok.days.map((d) => (
              <li key={d.date} className="flex justify-between gap-3 border-t border-line py-1.5">
                <span className="font-medium">{d.date}</span>
                <span className="text-ink-2">{d.skipped ? `only ${d.people} people matched, left alone` : `${d.people} people · ${d.changed} changed${d.kept ? ` · ${d.kept} portal edits kept` : ""}`}</span>
              </li>
            ))}
          </ul>
          {ok.newPeople.length > 0 && <p><span className="font-semibold">New names that will be added to Current CX:</span> {ok.newPeople.join(", ")}.</p>}
          {ok.teams.length > 0 && <p><span className="font-semibold">TL changes from the New Team table:</span> {ok.teams.join(", ")}</p>}
          {ok.notes.length > 0 && (
            <div>
              <p className="font-semibold">Notes typed on the sheet (shown only, not saved)</p>
              <ul>{ok.notes.map((n, i) => <li key={i} className="border-t border-line py-1.5 text-ink-2">{n}</li>)}</ul>
            </div>
          )}
          {ok.unknown.length > 0 && <p><span className="font-semibold">Names on the sheet that match nobody:</span> {ok.unknown.join(", ")}. They are not written, and any roster rows they already have are left as they are.</p>}
          {ok.differences.length > 0 && (
            <div>
              <p className="font-semibold">The AI and the written rules read these cells differently (the AI’s reading is used)</p>
              <ul>{ok.differences.slice(0, 12).map((x, i) => <li key={i} className="border-t border-line py-1.5 text-ink-2">“{x.tags}” {x.colour} ({x.team}): AI {x.ai} / rules {x.rules}</li>)}</ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
