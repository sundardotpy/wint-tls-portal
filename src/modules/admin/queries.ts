// What the admin page shows: where each setting comes from, saved Robylon sign-ins, the recent scheduled posts and a few database facts.
import "server-only";
import { pool } from "@/core/db";
import { settingStatuses } from "@/core/config";
import { recentLog } from "@/modules/slack-daily/log";
import { recentActions } from "@/modules/wint-actions/log";

// A fixed list, so the table names in the count queries never come from anywhere else.
const COUNTED = ["people", "roster_entries", "roster_assignments", "people_task_training", "cases", "robylon_connections", "slack_daily_posts", "slack_daily_log", "wint_action_log", "admin_settings"] as const;

export async function adminOverview() {
  const [settings, conns, posts, db, log, actions, counts] = await Promise.all([
    settingStatuses(),
    pool.query("select user_name, connected_at, updated_at from robylon_connections order by user_name"),
    pool.query("select kind, to_char(post_date, 'YYYY-MM-DD') as day, posted_at from slack_daily_posts order by post_date desc, kind limit 8"),
    pool.query("select current_database() as db, (select max(version) from schema_migrations) as latest, (select count(*)::int from schema_migrations) as applied"),
    recentLog(),
    recentActions(40),
    // Each count on its own, so a missing table shows as null instead of failing the rest.
    Promise.all(COUNTED.map((t) => pool.query(`select count(*)::int as n from ${t}`).then((r) => r.rows[0].n as number, () => null)))
      .then((ns) => Object.fromEntries(COUNTED.map((t, i) => [t, ns[i]])) as Record<string, number | null>),
  ]);
  return {
    settings,
    connections: conns.rows.map((r) => ({ name: r.user_name as string, connectedAt: new Date(r.connected_at).toISOString(), updatedAt: new Date(r.updated_at).toISOString() })),
    log, actions,
    posts: posts.rows.map((r) => ({ kind: r.kind as string, day: r.day as string, postedAt: new Date(r.posted_at).toISOString() })),
    db: { name: db.rows[0].db as string, latest: db.rows[0].latest as string, applied: db.rows[0].applied as number, counts },
  };
}
