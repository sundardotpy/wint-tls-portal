// Route /leave-analytics: opens Work distribution. Old leave links that still carry filters go on to the leave page.
import { redirect } from "next/navigation";

export default async function AnalyticsIndex({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = Object.entries(await searchParams).flatMap(([k, v]) => (v === undefined ? [] : [[k, v]]));
  redirect(sp.length ? `/leave-analytics/leave?${new URLSearchParams(sp)}` : "/leave-analytics/work-distribution");
}
