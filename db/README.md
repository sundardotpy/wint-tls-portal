# Database conventions

Migrations are plain SQL with dbmate markers (`-- migrate:up` / `-- migrate:down`), numbered `YYYYMMDDNNNNNN_name.sql`. Every migration must roll back cleanly; test up, down, up on a scratch database before applying to Neon.

## Modules and tables
`people` is the one shared table. Every module owns its own tables, reads `people` by id, and never writes to another module's tables.

| Module | Tables and views |
|---|---|
| shared | `people`, `channel_rules`, enums for teams and levels |
| roster | `roster_entries`, `roster_assignments`, views `roster_day`, `channel_staffing`, `roster_rule_violations`, `roster_sync_runs` (sync history), `roster_day_hash` (what the sheet said per day at the last Apps Script sync, so unchanged days are skipped and TL overrides survive) |
| slots | `tl_slots` (reads `roster_day` to find TLs on duty) |
| tools | `tool_collections`, `tools` |
| sql | `sql_templates` (templates with `{{placeholders}}`; the portal only builds SQL, it never runs it against the Wint database) |
| cases | `cases` (priority, customer mobile and email found in the thread, saved last summary, `acked_at` for the Action needed flag), `case_threads` (Slack thread plus channel name), `case_messages` (every reply, with the alert log), `case_vips` (Slack user ids whose replies alert) |
| robylon | `robylon_tickets` (open-ticket metadata copied from the Robylon MCP server, `is_open` false once it leaves the open set), `robylon_sync_runs` (one row per pull, with the error if it failed) |

Adding a module (Team Management, Leave Analytics, SQL Repo, API Repo, 1:1s):
- Prefix new tables with the module name (`sqlrepo_queries`, `oneonone_notes`), except where the name is already unambiguous.
- Reference `people (id)`; do not copy names into module tables.
- Put reference data the module needs on Neon (like `tools`) in its migration, since the seed is local only.
- Expose cross-module reads through a view, so the owning module can change its tables without breaking readers.

## Scale notes
- Volume is small: about 70 people, one `roster_entries` row per person per day (about 25k rows a year). Existing indexes (`person_id, date` unique, `date`, `date, channel`) cover the roster and slot queries.
- Leave Analytics can be built entirely on `roster_entries.status` and `availability`; add an index on `(status, date)` when the first report is slow, not before.
- Team Management will want employment fields on `people` (email, Slack user id, joined and left dates). Add them in that module's migration; `is_active` already hides people who have left.
- Enum values are added with `alter type ... add value` (cannot run inside a transaction on older Postgres); prefer a lookup table for values that will change often.
