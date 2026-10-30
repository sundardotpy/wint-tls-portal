// Period, team and person filters. They live in the URL, so a view can be shared.
import Link from "next/link";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { shortDate } from "@/core/dates";
import { NavSegmented } from "@/core/ui/Segmented";
import { Select } from "@/core/ui/Select";
import { ALL, LEVELS, REQUEST_STATUSES, REQUEST_TYPES, SHIFTS, STATUSES, presets, toQuery, type Filters } from "../filters";

type Props = {
  view: string; filters: Filters; today: string; bounds: { first: string; last: string };
  teams: string[]; people: { id: number; name: string; pod: string }[];
  /** Leave balances are a snapshot, so the period does not apply there. */
  hidePeriod?: boolean;
};

const field = "min-h-11 w-full min-w-0 rounded-[12px] border border-line bg-surface px-3 text-base md:min-h-10 md:text-sm";

/** Period, team and person. A plain GET form, so the filtered page is a link you can share. One line you tap open on a phone. */
export function FilterBar(props: Props) {
  const { filters, people, hidePeriod } = props;
  const who = filters.person ? people.find((p) => p.id === filters.person)?.name ?? "One person" : filters.team === ALL ? "Everyone" : filters.team;
  const summary = `${hidePeriod ? "" : `${shortDate(filters.from)} to ${shortDate(filters.to)} · `}${who}`;
  return (
    <div className="mb-5">
      <details className="group rounded-[18px] border border-line bg-surface md:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 px-4 text-[14px] [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-4 shrink-0 text-ink-2" />
          <span className="min-w-0 flex-1 truncate font-medium">{summary}</span>
          <span className="text-[12px] text-ink-2">Filters</span>
          <ChevronDown className="size-4 shrink-0 text-ink-3 transition-transform group-open:rotate-180" />
        </summary>
        <div className="border-t border-line p-4"><Form {...props} /></div>
      </details>
      <div className="hidden rounded-[20px] border border-line bg-surface p-4 md:block"><Form {...props} /></div>
    </div>
  );
}

function Form({ view, filters, today, bounds, teams, people, hidePeriod }: Props) {
  const list = presets(today, bounds);
  const active = list.find((p) => p.from === filters.from && p.to === filters.to)?.key;
  const shown = filters.team === ALL ? people : people.filter((p) => p.pod === filters.team);
  const label = "text-[11px] font-semibold text-ink-2";
  return (
    <form method="get" className="grid grid-cols-2 gap-x-3 gap-y-3 md:flex md:flex-wrap md:items-end md:gap-x-4">
      <input type="hidden" name="view" value={view} />
      {hidePeriod && <><input type="hidden" name="from" value={filters.from} /><input type="hidden" name="to" value={filters.to} /></>}
      {!hidePeriod && (
        <>
          <div className="col-span-2 flex flex-col gap-1">
            <span className={label}>Period</span>
            <div className="no-scrollbar -mx-1 overflow-x-auto px-1">
              <NavSegmented label="Period" value={active ?? "custom"}
                items={[...list.map((p) => ({ value: p.key, label: p.label, href: `/leave-analytics/leave?${toQuery({ ...filters, from: p.from, to: p.to }, bounds, { view })}` })),
                  // Dates typed by hand match no preset: show that, and keep the current page if it is tapped.
                  ...(active ? [] : [{ value: "custom", label: "Custom", href: `/leave-analytics/leave?${toQuery(filters, bounds, { view })}` }])]} />
            </div>
          </div>
          <label className="flex min-w-0 flex-col gap-1"><span className={label}>From</span><input type="date" name="from" defaultValue={filters.from} min={bounds.first} max={bounds.last} className={field} /></label>
          <label className="flex min-w-0 flex-col gap-1"><span className={label}>To</span><input type="date" name="to" defaultValue={filters.to} min={bounds.first} max={bounds.last} className={field} /></label>
        </>
      )}
      <div className="flex min-w-0 flex-col gap-1"><span className={label}>Team</span>
        <Select name="team" size="sm" aria-label="Team" defaultValue={filters.team} options={[{ value: ALL, label: "Everyone" }, ...teams.map((t) => ({ value: t, label: t }))]} /></div>
      <div className="flex min-w-0 flex-col gap-1"><span className={label}>Person</span>
        <Select name="person" size="sm" aria-label="Person" defaultValue={filters.person ? String(filters.person) : ""} options={[{ value: "", label: "Everyone" }, ...shown.map((p) => ({ value: String(p.id), label: p.name }))]} /></div>
      <details className="group/more col-span-2 w-full">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-[13px] font-medium text-ink-2 [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 transition-transform group-open/more:rotate-180" />More filters
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Pick name="who" label="People" value={filters.who} options={[["active", "Active"], ["former", "Former"], ["all", "Active and former"]]} />
          <Pick name="level" label="Level" value={filters.level} options={[[ALL, "All levels"], ...LEVELS.map((l) => [l, l] as [string, string])]} />
          <Pick name="status" label="Roster status" value={filters.status} options={[[ALL, "Any"], ...STATUSES.map((l) => [l, l.replace("_", " ")] as [string, string])]} />
          <Pick name="rtype" label="Request type" value={filters.rtype} options={[[ALL, "Any"], ...REQUEST_TYPES.map((l) => [l, l.replace("_", " ")] as [string, string])]} />
          <Pick name="rstatus" label="Request status" value={filters.rstatus} options={[[ALL, "Any"], ...REQUEST_STATUSES.map((l) => [l, l] as [string, string])]} />
          <Pick name="flag" label="Timing" value={filters.flag} options={[["all", "Any"], ["sameday", "Same-day"], ["backdated", "Backdated"]]} />
          <Pick name="shift" label="Shift" value={filters.shift} options={[[ALL, "Both"], ...SHIFTS.map((l) => [l, l] as [string, string])]} />
          <Pick name="kind" label="Late or early" value={filters.kind} options={[["all", "Both"], ["late_login", "Late login"], ["early_logoff", "Early logoff"]]} />
        </div>
      </details>
      <div className="col-span-2 flex justify-end gap-2 md:ml-auto">
        <Link href={`/leave-analytics/leave?view=${view}&team=all`} className="rounded-full border border-line px-4 py-2.5 text-[13px] text-ink-2 hover:bg-sunken">Reset</Link>
        <button type="submit" className="rounded-full bg-brand-600 px-6 py-2.5 text-[13px] font-semibold text-on-brand active:scale-[0.98]">Apply</button>
      </div>
    </form>
  );
}

function Pick({ name, label, value, options }: { name: string; label: string; value: string; options: [string, string][] }) {
  return (
    <div className="flex min-w-0 flex-col gap-1"><span className="text-[11px] font-semibold text-ink-2">{label}</span>
      <Select name={name} size="sm" aria-label={label} defaultValue={value} options={options.map(([v, t]) => ({ value: v, label: t }))} /></div>
  );
}
