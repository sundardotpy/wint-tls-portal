"use server";
// Server action behind Run analysis: loads the full data, builds the payload and asks Ollama with the signed-in user's
// own key.

import { z } from "zod";
import { requireSession } from "@/core/auth";
import { askOllama, buildPayload, type AiResult } from "./ai";
import { getSetting } from "@/core/config";
import { ollamaKeyFor } from "@/core/ollama-key";
import { loadAnalytics } from "./data";

export type RunResult =
  | { ok: true; result: AiResult; model: string; ranAt: string; modelForecast: { date: string; weekday: string; expected: number; low: number; high: number; level: number; booked: number; holiday: string | null }[] }
  | { ok: false; error: string; needsKey?: boolean };

/** Runs only when someone clicks "Run analysis": builds the cleaned payload, asks Ollama, returns the write-up. */
const Scope = z.object({ from: z.string().optional(), to: z.string().optional(), team: z.string().max(60).optional(), person: z.string().max(10).optional() });

export async function runAnalysis(scope: z.input<typeof Scope>): Promise<RunResult> {
  const session = await requireSession();
  const parsed = Scope.safeParse(scope);
  if (!parsed.success) return { ok: false, error: "Those filters are not valid." };
  // The analysis runs only on the signed-in person's own key.
  const key = await ollamaKeyFor(session.name);
  if (!key) return { ok: false, needsKey: true, error: "Add your Ollama API key to run the analysis." };
  const a = await loadAnalytics(parsed.data, { full: true });
  const out = await askOllama(buildPayload(a), key, { host: await getSetting("OLLAMA_HOST"), model: await getSetting("OLLAMA_MODEL") });
  if (!out.ok) return out;
  return {
    ok: true, result: out.result, model: out.model, ranAt: new Date().toISOString(),
    modelForecast: a.forecast.days.map((d) => ({ date: d.date, weekday: d.weekday, expected: d.expected, low: d.low, high: d.high, level: d.level, booked: d.booked, holiday: d.holiday })),
  };
}
