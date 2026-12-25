"use client";
// The slot planner: drag TLs into order and see the day's timeline, then publish.

import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { useMemo, useState, useTransition } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlertTriangle, GripVertical } from "lucide-react";
import { CHANNEL_SHORT, STATUS_LABEL, type Channel, type Status } from "@/core/channels";
import { fmtMinutes, nowMinutesIST } from "@/core/dates";
import { useClock } from "@/core/useClock";
import { Avatar } from "@/core/ui/Avatar";
import { Button } from "@/components/ui/button";
import { Tag, STATUS_TAG } from "@/core/ui/Tag";
import { cn } from "cn";
import { arrange, outsideHalf, slotGroup, splitDay, windowMid, type SlotGroup, type SlotWindow } from "../split";
import { publishSlots } from "../actions";
import type { DutyTL, PublishedSlot } from "../queries";

const PX_PER_MIN = 0.9;

type Item = { id: number; name: string; avatarUrl?: string | null; group?: SlotGroup; start: number; end: number; locked?: boolean };

const HALF_LABEL: Record<SlotGroup, string | null> = { first: "First half only", second: "Second half only", full: null };

function SlotBlock({ item, draft, now, next }: { item: Item; draft: boolean; now: number | null; next: boolean }) {
  const s = useSortable({ id: item.id, disabled: !draft || item.locked });
  const live = now != null && now >= item.start && now < item.end;
  const pct = live ? ((now! - item.start) / (item.end - item.start)) * 100 : 0;
  return (
    <li
      ref={s.setNodeRef}
      style={{ transform: CSS.Transform.toString(s.transform), transition: s.transition, minHeight: Math.max(68, (item.end - item.start) * PX_PER_MIN) }}
      className={cn("relative flex items-stretch gap-3", s.isDragging && "z-10")}
    >
      <div className="w-14 shrink-0 pt-3 text-right md:w-16">
        <p className={cn("text-[13px] font-semibold", live && "text-brand-700")}>{fmtMinutes(item.start).replace(/ (AM|PM)/, "")}</p>
        <p className="text-[11px] font-medium text-ink-3">{fmtMinutes(item.start).slice(-2)}</p>
      </div>
      <div className="relative flex w-3 shrink-0 justify-center">
        <span className={cn("absolute inset-y-0 w-0.5", live ? "bg-brand-600" : "bg-line")} />
        <span className={cn("relative mt-4 size-3 rounded-full border-2", live ? "border-brand-600 bg-brand-600" : "border-line-strong bg-surface")} />
      </div>
      <div
        className={cn(
          "mb-2 flex flex-1 items-center gap-3 overflow-hidden rounded-lg border px-3.5 py-3 md:px-4",
          live ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-line bg-surface",
          s.isDragging && "shadow-lg",
        )}
      >
        {draft && !item.locked && (
          <Button type="button" variant="quiet" size="icon-sm" {...s.attributes} {...s.listeners} aria-label={`Drag ${item.name}`} className="-ml-1 cursor-grab touch-none active:scale-100 active:cursor-grabbing">
            <GripVertical className="size-5" />
          </Button>
        )}
        <Avatar name={item.name} src={item.avatarUrl} strong={live} size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">{item.name}</p>
          <p className="text-xs font-medium text-ink-2">{fmtMinutes(item.start)} to {fmtMinutes(item.end)} · {item.end - item.start} min</p>
          {live && <div className="mt-2 h-1 overflow-hidden rounded-full bg-brand-100"><div className="h-full bg-brand-600" style={{ width: `${pct}%` }} /></div>}
        </div>
        {item.group && HALF_LABEL[item.group] && <Tag kind="extra">{HALF_LABEL[item.group]}</Tag>}
        {item.locked && <Tag kind="shift">12 to 9 · fixed</Tag>}
        {live && <Tag kind="tl">On slot now</Tag>}
        {!live && next && <Tag>Up next</Tag>}
      </div>
    </li>
  );
}

function Side({ onDuty, off }: { onDuty: DutyTL[]; off: DutyTL[] }) {
  return (
    <aside className="flex w-full flex-col gap-4 lg:w-[340px] lg:shrink-0">
      <Card asChild className="gap-0 px-[18px] py-4"><section>
        <h2 className="mb-2.5 text-sm font-semibold">In today&apos;s rotation · {onDuty.length}</h2>
        <ul className="flex flex-col gap-2.5">
          {onDuty.map((t) => (
            <li key={t.personId} className="flex items-center gap-2.5">
              <Avatar name={t.name} src={t.avatarUrl} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">{t.name}</span>
                <span className="block text-[11px] text-ink-3">{t.channels.length ? `Supervising ${t.channels.map((c) => CHANNEL_SHORT[c as Channel]).join(", ")}` : t.evening ? "12 to 9 · fixed last slot" : "10 to 7"}</span>
              </span>
              <Tag kind={t.status === "extra_day" || t.status === "half_day" ? "extra" : "edited"}>
                {t.status === "extra_day" ? "Extra day" : t.status === "half_day" ? (HALF_LABEL[slotGroup(t.status, t.availability)] ?? "Half day") : "Working"}
              </Tag>
            </li>
          ))}
          {onDuty.length === 0 && <li className="text-xs text-ink-3">No rotation TLs are working this day.</li>}
        </ul>
      </section></Card>
      <Card asChild className="gap-0 px-[18px] py-4"><section>
        <h2 className="mb-2.5 text-sm font-semibold">Not on slots today</h2>
        <ul className="flex flex-col gap-2.5">
          {off.map((t) => (
            <li key={t.personId} className="flex items-center gap-2.5">
              <Avatar name={t.name} src={t.avatarUrl} />
              <span className="flex-1 text-[13px] font-semibold">{t.name}</span>
              <Tag kind={STATUS_TAG[t.status] ?? "neutral"}>{STATUS_LABEL[t.status as Status]}</Tag>
            </li>
          ))}
        </ul>
      </section></Card>
    </aside>
  );
}

export function SlotBoard({ date, today, onDuty, off, published, nowMinute, hours }: {
  date: string; today: string; onDuty: DutyTL[]; off: DutyTL[]; published: PublishedSlot[]; nowMinute: number; hours: SlotWindow;
}) {
  // The server only knows the minute it rendered in; the browser keeps it moving so the live slot, progress bar and "Up next" stay true.
  const clock = useClock({ today, minute: nowMinute });
  const liveNow = date === clock.today ? clock.minute : null;
  const names = useMemo(() => new Map([...onDuty, ...off].map((t) => [t.personId, t.name])), [onDuty, off]);
  published.forEach((p) => names.set(p.personId, p.name));
  const avatars = new Map([...onDuty, ...off, ...published].map((t) => [t.personId, t.avatarUrl]));
  const groups = new Map([...onDuty, ...off].map((t) => [t.personId, slotGroup(t.status, t.availability)]));
  const groupOf = (id: number): SlotGroup => groups.get(id) ?? "full";
  // TLs on 12 to 9 hold the last slots, fixed. Only the others are arranged.
  const eveningIds = onDuty.filter((t) => t.evening).map((t) => t.personId);
  const isEvening = (id: number) => eveningIds.includes(id);
  const dutyIds = arrange(onDuty.filter((t) => !t.evening).map((t) => t.personId), groupOf);
  const publishedIds = published.filter((p) => !isEvening(p.personId)).map((p) => p.personId);
  const allDuty = [...dutyIds, ...eveningIds];
  const allPublished = published.map((p) => p.personId);
  const mismatch = published.length > 0 && (allPublished.some((id) => !allDuty.includes(id)) || allDuty.some((id) => !allPublished.includes(id)));

  const [draft, setDraft] = useState(published.length === 0);
  const [order, setOrder] = useState<number[]>(published.length ? publishedIds : dutyIds);
  const misfits = draft ? outsideHalf(hours, order, groupOf, eveningIds.length) : [];
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }), // long press on mobile
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const items: Item[] = draft
    ? splitDay(hours, order.length, eveningIds.length).map((s, i) => {
        const id = i < order.length ? order[i] : eveningIds[i - order.length];
        return { id, name: names.get(id) ?? "?", avatarUrl: avatars.get(id), group: groupOf(id), locked: i >= order.length, ...s };
      })
    : published.map((p) => ({ id: p.personId, name: p.name, avatarUrl: p.avatarUrl, group: groupOf(p.personId), start: p.start, end: p.end, locked: isEvening(p.personId) }));
  const liveIndex = liveNow == null ? -1 : items.findIndex((i) => liveNow >= i.start && liveNow < i.end);

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id || !order.includes(Number(e.over.id))) return; // the fixed 12 to 9 slots are not drop targets
    setOrder((o) => arrange(arrayMove(o, o.indexOf(Number(e.active.id)), o.indexOf(Number(e.over!.id))), groupOf)); // half day TLs snap back to their half
  }

  function resplit() {
    const keep = publishedIds.filter((id) => dutyIds.includes(id));
    setOrder(arrange([...keep, ...dutyIds.filter((id) => !keep.includes(id))], groupOf));
    setDraft(true);
  }

  function publish() {
    setError(null);
    start(async () => {
      const r = await publishSlots({ date, order });
      if (r.ok) setDraft(false);
      else setError(r.error);
    });
  }

  const n = items.length;
  const pub = published[0];

  return (
    <div className="flex flex-col gap-4 px-4 pb-8 pt-4 md:gap-5 md:px-6 md:pt-5">
      <Card asChild className="flex-row flex-wrap items-center gap-3 px-4 py-3.5 md:px-5 md:py-4"><section>
        <div className="mr-auto min-w-0">
          <p className="text-[15px] font-semibold">{n} TL{n === 1 ? "" : "s"} on duty{n > 0 && ` · ${fmtMinutes(items[0].start)} to ${fmtMinutes(items[n - 1].end)} split equally`}</p>
          {!n && <p className="text-xs text-ink-3">Nobody in the rotation is working this day.</p>}
        </div>
        {draft ? (
          <>
            <Tag kind="extra">Draft</Tag>
            {published.length > 0 && <Button variant="ghost" onClick={() => { setOrder(publishedIds); setDraft(false); }}>Cancel</Button>}
            {published.length === 0 && <Button variant="ghost" onClick={() => setOrder(dutyIds)}>Reset order</Button>}
            <Button onClick={publish} disabled={pending || order.length === 0 || misfits.length > 0}>{pending ? "Publishing…" : "Publish board"}</Button>
          </>
        ) : (
          <>
            {pub?.publishedAt && (
              <Tag kind="edited">
                Published {fmtMinutes(nowMinutesIST(new Date(pub.publishedAt)))}
                {pub.publishedBy ? ` by ${pub.publishedBy}` : ""}
              </Tag>
            )}
            <Button variant="outline" onClick={() => { setOrder(publishedIds); setDraft(true); }}>Edit order</Button>
          </>
        )}
      </section></Card>

      {!draft && mismatch && (
        <Alert role="status" variant="warning" className="flex-wrap items-center">
          <AlertTriangle />
          <span className="mr-auto">The roster changed after publishing. The TLs on duty no longer match this board.</span>
          <Button variant="outline" onClick={resplit}>Re-split</Button>
        </Alert>
      )}
      {misfits.length > 0 && (
        <Alert variant="warning">
          <AlertTriangle />
          <span>{misfits.map((id) => names.get(id)).join(", ")} cannot fit in their half at this size. Too many TLs are on the same half day, so an equal slot runs past {fmtMinutes(windowMid(hours))}.</span>
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <Card asChild className="min-w-0 flex-1 gap-0 px-3 py-4 md:px-6 md:py-5"><section>
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-3">No slots to show for this day.</p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                <ol aria-label="Slots">
                  {items.map((it, i) => <SlotBlock key={it.id} item={it} draft={draft} now={draft ? null : liveNow} next={liveIndex >= 0 && i === liveIndex + 1} />)}
                </ol>
              </SortableContext>
            </DndContext>
          )}
          {items.length > 0 && (
            <div className="flex items-center gap-3">
              <div className="w-14 text-right md:w-16"><p className="text-[13px] font-semibold">{fmtMinutes(items[n - 1].end).replace(/ (AM|PM)/, "")}</p><p className="text-[11px] font-medium text-ink-3">{fmtMinutes(items[n - 1].end).slice(-2)}</p></div>
              <p className="pl-6 text-xs font-medium text-ink-3">End of query window</p>
            </div>
          )}
        </section></Card>
        <Side onDuty={onDuty} off={off} />
      </div>
    </div>
  );
}
