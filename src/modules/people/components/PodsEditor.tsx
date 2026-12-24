"use client";
// Each active associate's TL and primary channel (Calls or General), grouped by TL. Saves on change; a failed save puts it back.
// Shown to Senior TLs on Current CX and on the admin page; the server actions check the same rule.

import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { useState } from "react";
import { Avatar } from "@/core/ui/Avatar";
import { Segmented } from "@/core/ui/Segmented";
import { OptionSelect } from "@/core/ui/OptionSelect";
import { LevelTag } from "@/core/ui/Tag";
import { setPod, setPrimaryChannel } from "../actions";
import type { PersonRow } from "../types";

type Pod = { tlId: number | null; calls: boolean };

export function PodsEditor({ people, q = "" }: { people: PersonRow[]; q?: string }) {
  const tls = people.filter((p) => p.isActive && p.team === "tl");
  const associates = people.filter((p) => p.isActive && p.team === "ir");
  const [pods, setPods] = useState<Record<number, Pod>>(() => Object.fromEntries(associates.map((p) => [p.id, { tlId: p.tlId, calls: p.callingTeam }])));
  const [error, setError] = useState<string | null>(null);
  const tlName = new Map(tls.map((t) => [t.id, t.name]));

  const change = (p: PersonRow, next: Partial<Pod>) => {
    const before = pods[p.id];
    setError(null);
    setPods((cur) => ({ ...cur, [p.id]: { ...cur[p.id], ...next } }));
    const save = next.tlId !== undefined ? setPod(p.id, next.tlId) : setPrimaryChannel(p.id, next.calls!);
    void save.then((r) => { if (!r.ok) { setPods((cur) => ({ ...cur, [p.id]: before })); setError(`${p.name}: ${r.error}`); } });
  };

  const shown = associates.filter((p) => p.name.toLowerCase().includes(q));
  const groups = [...Map.groupBy(shown, (p) => pods[p.id]?.tlId ?? null)]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : (tlName.get(a) ?? "").localeCompare(tlName.get(b) ?? "")));
  const callers = associates.filter((p) => pods[p.id]?.calls).length;

  return (
    <div className="flex max-w-4xl flex-col gap-5">
      <p className="px-1 text-[13px] text-ink-2"><b className="font-semibold text-ink">{callers}</b> of {associates.length} associates on Calls, the rest General.</p>
      {error && <Alert variant="destructive">{error}</Alert>}
      {groups.length === 0 && <Empty>No associates found.</Empty>}
      {groups.map(([tlId, rows]) => (
        <section key={tlId ?? "none"}>
          <h2 className="mb-2 px-1 text-[12px] font-semibold text-ink-2">{tlId === null ? "No TL assigned" : `Team ${tlName.get(tlId) ?? "?"}`} · {rows.length}</h2>
          <Card asChild className="gap-0 overflow-hidden py-0"><ul>
            {rows.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-4 py-3 first:border-0">
                <Avatar name={p.name} src={p.avatarUrl} size={34} />
                <p className="flex min-w-0 flex-1 basis-36 items-center gap-1.5"><span className="truncate text-[14px] font-semibold">{p.name}</span><LevelTag level={p.level} /></p>
                <OptionSelect aria-label={`${p.name}'s TL`} size="sm" className="w-44" value={pods[p.id].tlId === null ? "" : String(pods[p.id].tlId)}
                  onChange={(v) => change(p, { tlId: v ? Number(v) : null })}
                  options={[{ value: "", label: "No TL" }, ...tls.map((t) => ({ value: String(t.id), label: t.name }))]} />
                <Segmented label={`${p.name}'s primary channel`} size="sm" square value={pods[p.id].calls ? "calls" : "general"}
                  onChange={(v) => change(p, { calls: v === "calls" })} items={[{ value: "calls", label: "Calls" }, { value: "general", label: "General" }]} />
              </li>
            ))}
          </ul></Card>
        </section>
      ))}
    </div>
  );
}
