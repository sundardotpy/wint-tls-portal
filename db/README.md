# Database conventions

Migrations are plain SQL with dbmate markers (`-- migrate:up` / `-- migrate:down`), numbered `YYYYMMDDNNNNNN_name.sql`. Every migration must roll back cleanly; test up, down, up on a scratch database before applying to Neon.

## Modules and tables
`people` is the one shared table. Every module owns its own tables, reads `people` by id, and never writes to another module's tables.

| Module | Tables and views |
|---|---|
| shared | `people`, `channel_rules`, enums for teams and levels |
| roster | `roster_entries`, `roster_assignments`, views `roster_day`, `channel_staffing`, `roster_rule_violations`, `roster_sync_runs` (sync history) |
| slots | `tl_slots` (reads `roster_day` to find TLs on duty) |
| tools | `tool_collections`, `tools` |
| sql | `sql_templates` (templates with `{{placeholders}}`; the portal only builds SQL, it never runs it against the Wint database) |
| people | `people_log`, `people_task_training` |
| analytics | `analytics_toggle_days` (one row per agent per day) |
| robylon | `robylon_connections` (the Robylon sign-in used by Analytics and RCA), `robylon_tickets` (RCA's fallback when Robylon is down) |
| rca | `rca_sessions`, `rca_messages`, `rca_cases`, `rca_evidence` |
| issues | `issues` |
| wint-actions | `wint_action_log` |
| admin | `admin_settings` (encrypted settings) |

Adding a module:
- Prefix new tables with the module name (`rca_cases`, `oneonone_notes`), except where the name is already unambiguous.
- Reference `people (id)`; do not copy names into module tables.
- Put reference data the module needs on Neon (like `tools`) in its migration, since there is no seed.
- Expose cross-module reads through a view, so the owning module can change its tables without breaking readers.

## Scale notes
- Volume is small: about 70 people, one `roster_entries` row per person per day (about 25k rows a year). Existing indexes (`person_id, date` unique, `date`, `date, channel`) cover the roster and slot queries.
- Leave Analytics can be built entirely on `roster_entries.status` and `availability`; add an index on `(status, date)` when the first report is slow, not before.
- Team Management will want employment fields on `people` (email, Slack user id, joined and left dates). Add them in that module's migration; `is_active` already hides people who have left.
- Enum values are added with `alter type ... add value` (cannot run inside a transaction on older Postgres); prefer a lookup table for values that will change often.
