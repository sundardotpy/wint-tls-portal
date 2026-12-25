// Runs a scheduled roster job. cron-job.org gives up after 30 seconds and a sheet can take longer to read, so after 20 the answer is
// "still running" and the job finishes behind it. Every run is kept in roster_sync_runs, which Admin > Overview reads.
import "server-only";
import { after, NextResponse } from "next/server";
import { cronRefusal } from "@/core/cron";
import { todayIST } from "@/core/dates";
import { pool } from "@/core/db";

export type Job = "cron-sync" | "people-check";
/** `reply` goes back to the scheduler, which stores it outside the portal: counts only, no names. */
type Done<R> = { reply: R; keep?: unknown; unknown?: string[] };

const record = (job: Job, keep: unknown, unknown: string[], error: string | null) =>
  // dry_run: these rows are the job's own log. The days a sync writes have their own rows.
  pool.query("insert into roster_sync_runs (source, date, dry_run, unknown, statuses, skipped) values ($1, $2, true, $3, $4, $5)", [job, todayIST(), unknown, JSON.stringify(keep), error]);

export async function runJob<R extends object>(job: Job, work: () => Promise<Done<R>>) {
  try {
    const { reply, keep, unknown } = await work();
    await record(job, keep ?? reply, unknown ?? [], null);
    return { ok: true as const, ...reply };
  } catch (e) {
    const error = e instanceof Error ? e.message : "The job failed.";
    console.error(`[${job}]`, error);
    await record(job, {}, [], error).catch(() => {});
    return { ok: false as const, error };
  }
}

export async function cronJob(req: Request, job: Job, work: () => Promise<Done<object>>, waitMs = 20_000) {
  const refused = await cronRefusal(req);
  if (refused) return refused;
  const running = runJob(job, work);
  after(running);
  const r = await Promise.race([running, new Promise<null>((resolve) => setTimeout(resolve, waitMs, null))]);
  return r ? NextResponse.json(r, { status: r.ok ? 200 : 502 }) : NextResponse.json({ ok: true, running: true }, { status: 202 });
}
