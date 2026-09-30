// Daily roster sync (9:40 AM IST). Run by .github/workflows/roster-sync.yml, or by hand:
//   DATABASE_URL=... GOOGLE_SERVICE_ACCOUNT_JSON="$(cat key.json)" DRY_RUN=1 npx tsx scripts/sync-roster.ts
// See docs/ROSTER_SYNC.md for the keys it needs.
import { addDays, todayIST } from "../src/core/dates";
import { syncRoster, type DayResult } from "../src/modules/roster/sync/run";

const DEFAULT_SHEET = "1NTpBPmdpcwfTjBXJFbnpyZ-v1Nzd7q85yndn-d4fBvQ"; // "CX Team Essentials"

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

async function slack(text: string) {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url) return;
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
  if (!r.ok) console.error(`Slack post failed (${r.status})`);
}

function line(r: DayResult) {
  if (r.skipped) return `• ${r.date}: *not synced*, ${r.skipped}`;
  const s = Object.entries(r.statuses).map(([k, v]) => `${v} ${k.replace("_", " ")}`).join(", ");
  return `• ${r.date}: ${r.written} people (${s})`;
}

async function main() {
  const days = Number(process.env.SYNC_DAYS ?? 7);
  const start = process.env.SYNC_FROM || todayIST();
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const dryRun = process.env.DRY_RUN === "1";

  const results = await syncRoster({
    sa: JSON.parse(need("GOOGLE_SERVICE_ACCOUNT_JSON")),
    sheetId: process.env.ROSTER_SHEET_ID || DEFAULT_SHEET,
    tab: process.env.ROSTER_TAB || "Roster CX Team",
    databaseUrl: need("DATABASE_URL"),
    dates,
    dryRun,
    minRows: Number(process.env.MIN_ROWS ?? 20),
  });

  const unknown = [...new Set(results.flatMap((r) => r.unknown))];
  const failed = results.filter((r) => r.skipped);
  const head = `${failed.length ? ":warning:" : ":white_check_mark:"} Roster sync ${dryRun ? "(dry run) " : ""}for ${dates[0]}${days > 1 ? ` to ${dates.at(-1)}` : ""}`;
  const msg = [head, ...results.map(line), unknown.length ? `Unknown names on the sheet (add them to people or aliases): ${unknown.join(", ")}` : ""].filter(Boolean).join("\n");
  console.log(msg);
  await slack(msg);
  if (results[0]?.skipped) process.exit(1); // today was not synced; later days may simply not be planned yet
}

main().catch(async (e) => {
  const msg = `:x: Roster sync failed: ${e instanceof Error ? e.message : String(e)}`;
  console.error(msg);
  await slack(msg).catch(() => {});
  process.exit(1);
});
