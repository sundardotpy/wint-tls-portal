"use client";
// The AI tab: what gets sent, the Run button, and the forecast and advice that come back (or the prompt to add an Ollama
// key).

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { openSettings } from "@/core/shell/settings-events";
import { dayParts, shortDate } from "@/core/dates";
import { cn } from "@/core/ui/cn";
import { runAnalysis, type RunResult } from "../actions";
import { Card, heat, heatText } from "./ui";

type Done = Extract<RunResult, { ok: true }>;
const KEY_BASE = "leave-ai-analysis";
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const LEVEL = { quiet: "Quiet", normal: "Normal", heavy: "Heavy" } as const;

export function AiAnalysis({ hasKey, today, sends, scope, scopeLabel }: { hasKey: boolean; today: string; sends: string[]; scope: Record<string, string>; scopeLabel: string }) {
  const [run, setRun] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener("wtl:keys-changed", refresh);
    return () => window.removeEventListener("wtl:keys-changed", refresh);
  }, [router]);
  const KEY = `${KEY_BASE}:${JSON.stringify(scope)}`;

  // Tabs are links, so the page remounts when you come back. Keep today's result for the session.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      setRun(null);
      if (raw) { const v = JSON.parse(raw) as { day: string; run: Done }; if (v.day === today) setRun(v.run); }
    } catch { /* storage can be blocked */ }
  }, [today, KEY]);

  const go = () => {
    // The analysis runs on your own key. Without one, ask for it instead of running.
    if (!hasKey) { openSettings("keys", true); return; }
    setError(null);
    start(async () => {
      const r = await runAnalysis(scope);
      if (!r.ok) { if (r.needsKey) openSettings("keys", true); setError(r.error); return; }
      setRun(r);
      try { sessionStorage.setItem(KEY, JSON.stringify({ day: today, run: r })); } catch { /* ignore */ }
    });
  };

  const byDate = new Map(run?.modelForecast.map((d) => [d.date, d]));
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-wrap items-center gap-4 rounded-[24px] bg-ink p-6 text-surface md:p-8">
        <div className="mr-auto max-w-xl">
          <p className="text-[12px] font-semibold opacity-70">AI forecast and patterns</p>
          <p className="display mt-2 text-[28px] leading-[1.1] md:text-[34px]">{run ? run.result.headline : "Next week's leave, explained in plain words."}</p>
          <p className="mt-3 text-[13px] leading-5 opacity-75">
            <span className="mb-1 block font-semibold opacity-90">Scope: {scopeLabel}</span>
            {run ? `Written by ${run.model} on your key at ${new Date(run.ranAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" })}. Run it again after the roster changes.` : "Nothing is sent until you click, and only what the filters above cover. We send a cleaned summary of the numbers below, not the roster or any Slack messages."}
          </p>
        </div>
        <button type="button" onClick={() => go()} disabled={pending}
          className="rounded-full bg-brand-600 px-6 py-3 text-[14px] font-semibold text-on-brand transition active:scale-[0.98] disabled:opacity-50">
          {pending ? "Analysing…" : !hasKey ? "Add your key to run" : run ? "Run again" : "Run analysis"}
        </button>
      </section>

      {!hasKey && (
        <div className="flex flex-wrap items-center gap-3 rounded-[18px] border border-line bg-surface px-5 py-4">
          <p className="mr-auto max-w-xl text-[13px] leading-5"><strong className="font-semibold">Bring your own Ollama key.</strong> The analysis runs on your key, so add it once in Settings. It is stored encrypted and never shown to anyone else.</p>
          <button type="button" onClick={() => openSettings("keys", true)} className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-surface">Add API key</button>
        </div>
      )}
      {error && <p role="alert" className="rounded-[14px] bg-leave-bg px-4 py-3 text-[13px] text-leave">{error}</p>}
      {pending && <p className="rounded-[14px] bg-sunken px-4 py-6 text-center text-sm text-ink-2">Reading the numbers and writing the forecast. This takes up to a minute.</p>}

      {!run && !pending && (
        <Card title="What gets sent" hint="Aggregates only. People are named by first name where a pattern is about them.">
          <ul className="grid gap-2 text-[13px] text-ink-2 md:grid-cols-2">
            {sends.map((s) => <li key={s} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-600" />{s}</li>)}
          </ul>
        </Card>
      )}

      {run && (
        <>
          <Card title="Next week, day by day" hint="Our model's number sits under the AI's call. The AI may adjust it for holidays and booked leave.">
            <div className="grid grid-cols-7 gap-1.5 md:gap-3">
              {run.result.forecast.map((f) => {
                const m = byDate.get(f.date);
                const lvl = f.level === "heavy" ? 4 : f.level === "normal" ? 2 : 0;
                return (
                  <div key={f.date} className="flex min-w-0 flex-col gap-1.5 rounded-[16px] p-2 md:p-3" style={{ background: heat(lvl), color: heatText(lvl) }}>
                    <span className="text-[11px] opacity-80">{m?.weekday ?? ""} {dayParts(f.date).day}</span>
                    <span className="display text-[26px] leading-none md:text-[34px]">{fmt(f.expected)}</span>
                    <span className="text-[11px] font-semibold">{LEVEL[f.level]}</span>
                    {m && <span className="text-[10px] opacity-75">model {fmt(m.expected)} ({fmt(m.low)}–{fmt(m.high)}){m.booked ? ` · ${fmt(m.booked)} booked` : ""}</span>}
                  </div>
                );
              })}
            </div>
            <ul className="mt-4 flex flex-col gap-1.5 text-[13px] leading-5 text-ink-2">
              {run.result.forecast.filter((f) => f.note).map((f) => <li key={f.date}><strong className="font-semibold text-ink">{shortDate(f.date)}: </strong>{f.note}</li>)}
            </ul>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {run.result.patterns.map((p) => (
              <article key={p.title} className="rounded-[22px] border border-line bg-surface p-5">
                <h3 className="text-[16px] font-semibold leading-6">{p.title}</h3>
                <p className="mt-1.5 text-[13px] leading-5 text-ink-2">{p.detail}</p>
                {p.people.length > 0 && <p className="mt-3 flex flex-wrap gap-1.5">{p.people.map((n) => <span key={n} className="rounded-full bg-sunken px-2.5 py-1 text-[12px]">{n}</span>)}</p>}
              </article>
            ))}
          </div>

          {run.result.actions.length > 0 && (
            <Card title="What to do this week">
              <ol className="flex flex-col gap-2.5">
                {run.result.actions.map((a, i) => <li key={i} className="flex gap-3 text-[14px] leading-5"><span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-semibold text-on-brand">{i + 1}</span>{a}</li>)}
              </ol>
            </Card>
          )}
          {run.result.caveats.length > 0 && <p className={cn("text-[12px] leading-5 text-ink-3")}>{run.result.caveats.join(" ")}</p>}
        </>
      )}
    </div>
  );
}
