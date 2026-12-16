// What the admin page shows: where each setting comes from, recent Wint actions and a few database facts.
import "server-only";
import { pool } from "@/core/db";
import { settingStatuses, type SettingStatus } from "@/core/config";
import { recentActions, type ActionLogRow } from "@/modules/wint-actions/log";

export type AdminOverview = {
  settings: Record<string, SettingStatus>;
  actions: ActionLogRow[];
  db: { name: string; latest: string; applied: number; counts: Record<string, number | null> };
};

// A fixed list, so the table names in the count queries never come from anywhere else.
const COUNTED = ["people", "roster_entries", "roster_assignments", "people_task_training", "wint_action_log", "admin_settings"] as const;

export async function adminOverview(): Promise<AdminOverview> {
  const [settings, actions, db, counts] = await Promise.all([
    settingStatuses(),
    recentActions(40),
    pool.query("select current_database() as db, (select max(version) from schema_migrations) as latest, (select count(*)::int from schema_migrations) as applied"),
    // Each count on its own, so a missing table shows as null instead of failing the rest.
    Promise.all(COUNTED.map((t) => pool.query(`select count(*)::int as n from ${t}`).then((r) => r.rows[0].n as number, () => null)))
      .then((ns) => Object.fromEntries(COUNTED.map((t, i) => [t, ns[i]])) as Record<string, number | null>),
  ]);
  return {
    settings, actions,
    db: { name: db.rows[0].db as string, latest: db.rows[0].latest as string, applied: db.rows[0].applied as number, counts },
  };
}
