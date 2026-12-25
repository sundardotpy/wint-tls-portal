// What the admin page shows: where each setting comes from, the controls, recent Wint actions, health and a few database facts.
import "server-only";
import { pool } from "@/core/db";
import { getControls, settingStatuses, type SettingStatus } from "@/core/config";
import { CONTROL_GROUPS, CONTROL_KEYS, CONTROLS, toStored, type ControlDef, type Controls } from "@/core/controls";
import { SETTINGS } from "@/core/config-defs";
import { fmtStamp, todayIST } from "@/core/dates";
import { connectedAt } from "@/modules/robylon/connection";
import { recentActions, type ActionLogRow } from "@/modules/wint-actions/log";
import type { Health } from "./status";

export type AdminOverview = {
  settings: Record<string, SettingStatus>;
  controls: Controls;
  actions: ActionLogRow[];
  health: Health;
  db: { name: string; latest: string; applied: number; counts: Record<string, number | null> };
};

// A fixed list, so the table names in the count queries never come from anywhere else.
const COUNTED = ["people", "roster_entries", "roster_assignments", "people_task_training", "wint_action_log", "admin_settings"] as const;

/** One row, or null when the table is missing or empty, so one bad table never takes the page down. */
const one = <T,>(sql: string, args: unknown[] = []): Promise<T | null> => pool.query(sql, args).then((r) => (r.rows[0] as T) ?? null, () => null);
const stamp = (d: Date | string | null | undefined) => (d ? fmtStamp(d) : null);

async function health(): Promise<Health> {
  const today = todayIST();
  const [people, sync, slots, toggle, robylon, failed, jobs] = await Promise.all([
    one<{ n: number }>("select count(*)::int as n from roster_entries where date = $1", [today]),
    one<{ at: Date }>("select max(ran_at) as at from roster_sync_runs where not dry_run"),
    one<{ n: number; by: string | null }>("select count(*)::int as n, max(published_by) as by from tl_slots where date = $1 and published_at is not null", [today]),
    one<{ at: Date }>("select max(saved_at) as at from analytics_toggle_days"),
    connectedAt().catch(() => null),
    one<{ n: number }>("select count(*)::int as n from wint_action_log where ok = false and at > now() - interval '7 days'"),
    pool.query("select distinct on (source) source as job, ran_at as at, skipped as error from roster_sync_runs where source in ('cron-sync', 'people-check') order by source, ran_at desc").then((r) => r.rows as { job: string; at: Date; error: string | null }[], () => []),
  ]);
  return {
    peopleToday: people?.n ?? null, lastSync: stamp(sync?.at), slotsToday: slots?.n ?? null, slotsBy: slots?.by ?? null,
    toggleSaved: stamp(toggle?.at), robylonSince: stamp(robylon), failedActions: failed?.n ?? null,
    jobs: jobs.map((j) => ({ ...j, at: fmtStamp(j.at) })),
  };
}

export async function adminOverview(): Promise<AdminOverview> {
  const [settings, controls, actions, h, db, counts] = await Promise.all([
    settingStatuses(), getControls(), recentActions(40), health(),
    pool.query("select current_database() as db, (select max(version) from schema_migrations) as latest, (select count(*)::int from schema_migrations) as applied"),
    Promise.all(COUNTED.map((t) => one<{ n: number }>(`select count(*)::int as n from ${t}`)))
      .then((rows) => Object.fromEntries(COUNTED.map((t, i) => [t, rows[i]?.n ?? null])) as Record<string, number | null>),
  ]);
  return {
    settings, controls, actions, health: h,
    db: { name: db.rows[0].db as string, latest: db.rows[0].latest as string, applied: db.rows[0].applied as number, counts },
  };
}

/** A control as the browser gets it: no functions, and values the way they are stored. */
export type ControlView = Pick<ControlDef, "type" | "label" | "hint" | "confirm"> & {
  key: string; value: string; fallback: string; source: SettingStatus["source"]; by: string | null; at: string | null;
  options?: readonly { value: string; label: string }[]; min?: number | string; max?: number | string; step?: number; unit?: string;
};

export function controlViews(o: Pick<AdminOverview, "settings" | "controls">) {
  return CONTROL_GROUPS.map((g) => ({
    title: g.title, hint: g.hint,
    controls: CONTROL_KEYS.filter((k) => CONTROLS[k].group === g.key).map((key): ControlView => {
      const { group: _, default: fallback, ...def } = CONTROLS[key] as ControlDef;
      if ("check" in def) delete (def as { check?: unknown }).check;
      const s = o.settings[key];
      return { ...def, key, value: toStored(o.controls[key]), fallback: toStored(fallback), source: s.source, by: s.by, at: stamp(s.at) };
    }),
  }));
}

/** What was last saved on this page, newest first. A secret shows only its name. */
export function lastChanges(settings: AdminOverview["settings"]) {
  const label = (key: string) => SETTINGS.find((s) => s.key === key)?.label ?? CONTROLS[key as keyof typeof CONTROLS].label;
  return Object.entries(settings).filter(([, s]) => s.at).sort(([, a], [, b]) => b.at!.localeCompare(a.at!)).slice(0, 8)
    .map(([key, s]) => ({ key, label: label(key), by: s.by!, at: fmtStamp(s.at!) }));
}
