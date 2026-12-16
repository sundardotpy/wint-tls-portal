"use client";
// Sync today in one click, or preview one week from the roster sheet and write exactly what was previewed.
import { useState, useTransition } from "react";
import { Button } from "@/core/ui/Button";
import { previewRoster, syncToday, writeRoster, type RosterPreview, type RosterWrite } from "../sheet/actions";

export function RosterSync({ start: initial }: { start: string }) {
  const [date, setDate] = useState(initial);
  const [preview, setPreview] = useState<RosterPreview | null>(null);
  const [written, setWritten] = useState<RosterWrite | null>(null);
  const [pending, start] = useTransition();
  const ok = preview?.ok ? preview : null;

  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <Button variant="primary" className="self-start" disabled={pending}
        onClick={() => start(async () => { setPreview(null); setWritten(null); setWritten(await syncToday()); })}>Sync today</Button>
      <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-ink-2">Or a whole week: any day in it</span>
          <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setPreview(null); setWritten(null); }}
            className="min-h-11 rounded-[14px] border border-line bg-surface px-3.5 text-base outline-none focus:border-ink md:text-sm" />
        </label>
        <Button disabled={pending || !date} onClick={() => start(async () => { setPreview(null); setWritten(null); setPreview(await previewRoster(date)); })}>Preview week</Button>
        {ok && !written?.ok && (
          <Button variant="primary" disabled={pending} onClick={() => {
            if (window.confirm("Replace these days' roster rows with the sheet? Rows edited in the portal are kept.")) start(async () => setWritten(await writeRoster(date, ok.hash)));
          }}>Write to the roster</Button>
        )}
      </div>
      {pending && <p className="text-ink-2">Reading the sheet. This can take a minute…</p>}
      {preview && !preview.ok && <p role="alert" className="rounded-[14px] bg-leave-bg px-3.5 py-2.5 text-leave">{preview.message}</p>}
      {written && <p role="status" className={written.ok ? "text-brand-700" : "text-leave"}>{written.message}</p>}
      {ok && !pending && (
        <>
          {ok.aiNote && <p className="rounded-[14px] bg-leave-bg px-3.5 py-2.5 text-leave">{ok.aiNote}</p>}
          <ul>
            {ok.days.map((d) => (
              <li key={d.date} className="flex justify-between gap-3 border-t border-line py-1.5">
                <span className="font-medium">{d.date}</span>
                <span className="text-ink-2">{d.skipped ? `only ${d.people} people matched, left alone` : `${d.people} people · ${d.changed} changed${d.kept ? ` · ${d.kept} portal edits kept` : ""}`}</span>
              </li>
            ))}
          </ul>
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
