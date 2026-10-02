"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, Search } from "lucide-react";
import { ThemeToggle } from "@/core/shell/ThemeToggle";
import { Tag, type TagKind } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import { DB_CONSOLE_URL, GROUP_CHANGE, GROUP_LOOKUP } from "../config";
import { previewSql, render, validateParam, type Values } from "../render";
import type { Risk, SqlTemplate } from "../types";

// Lookups carry no tag: they are plain "check this user" queries. Only changes are flagged.
const RISK_TAG: Partial<Record<Risk, { label: string; kind: TagKind }>> = {
  update: { label: "Changes data", kind: "extra" },
  delete: { label: "Deletes data", kind: "leave" },
};

function CopyButton({ text, disabled, label, primary }: { text: string; disabled: boolean; label: string; primary?: boolean }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 1800);
  }
  return (
    <button type="button" onClick={copy} disabled={disabled}
      className={cn("inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        primary ? "bg-brand-600 text-on-brand hover:bg-brand-700" : "border border-line-strong bg-surface hover:bg-sunken")}>
      {done ? <Check className="size-4" /> : <Copy className="size-4" />}{done ? "Copied" : label}
    </button>
  );
}

function MetabaseChip() {
  return (
    <a href={DB_CONSOLE_URL} target="_blank" rel="noopener noreferrer"
      className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-4 text-sm font-semibold leading-5 text-brand-700 transition-colors hover:bg-brand-100">
      Open Metabase <ExternalLink className="size-3.5" />
    </a>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-canvas p-4 font-mono text-[13px] leading-6 text-ink">{children}</pre>;
}

export function SqlBuilder({ templates, problems, loadError }: { templates: SqlTemplate[]; problems: { key: string; problems: string[] }[]; loadError: string | null }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(templates[0]?.key ?? "");
  const [values, setValues] = useState<Record<string, Values>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  // Changes first, then lookups; a query keeps its number whatever the search shows.
  const ordered = useMemo(() => [...templates.filter((x) => x.risk !== "read"), ...templates.filter((x) => x.risk === "read")], [templates]);
  const numberOf = (key: string) => ordered.findIndex((x) => x.key === key) + 1;

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return ordered;
    return ordered.filter((x) => `${x.title} ${x.description} ${x.category} ${x.key} ${x.sql}`.toLowerCase().includes(needle));
  }, [ordered, q]);
  const groups = [
    { title: GROUP_CHANGE, list: visible.filter((x) => x.risk !== "read") },
    { title: GROUP_LOOKUP, list: visible.filter((x) => x.risk === "read") },
  ].filter((g) => g.list.length > 0);

  const t = visible.find((x) => x.key === sel) ?? visible[0] ?? null; // if the open query is searched away, show the first match
  const v = (t && values[t.key]) || {};
  const main = t ? render(t.sql, t.params, v) : null;
  const check = t?.checkSql ? render(t.checkSql, t.params, v, { allowUnused: true }) : null;
  const isChange = t != null && t.risk !== "read";
  const confirmed = !isChange || !!(t && checked[t.key]);

  return (
    <>
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-4 py-3.5 md:px-8">
        <div className="mr-auto">
          <h1 className="text-[22px] font-bold md:text-xl">SQL Repo</h1>
          <p className="text-xs text-ink-3">Query templates for fixing and checking customer data</p>
        </div>
        <label className="relative order-3 block w-full md:order-none md:w-80">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search queries" aria-label="Search queries"
            className="min-h-10 w-full rounded-lg border border-line bg-canvas pl-9 pr-3 text-sm outline-none focus:border-brand-600" />
        </label>
        <ThemeToggle />
      </header>

      <div className="flex flex-col gap-4 px-4 pb-10 pt-4 md:px-8 md:pt-6">
        {loadError && <p role="alert" className="rounded-xl bg-leave-bg px-4 py-3 text-sm font-medium text-leave">{loadError} (has the SQL templates migration been applied?)</p>}
        {problems.length > 0 && (
          <div role="alert" className="rounded-xl bg-extra-bg px-4 py-3 text-[13px] font-medium text-extra">
            <p className="flex items-center gap-2"><AlertTriangle className="size-4" />{problems.length} template{problems.length === 1 ? " is" : "s are"} hidden because they failed a safety check:</p>
            <ul className="mt-1 list-disc pl-9 font-normal">{problems.map((p) => <li key={p.key}><b>{p.key}</b>: {p.problems.join("; ")}</li>)}</ul>
          </div>
        )}

        {templates.length === 0 && !loadError ? (
          <p className="rounded-[14px] border border-line bg-surface py-12 text-center text-sm text-ink-3">No templates yet.</p>
        ) : visible.length === 0 ? (
          <p className="rounded-[14px] border border-line bg-surface py-12 text-center text-sm text-ink-3">No queries match “{q}”.</p>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-[300px_1fr] md:items-start">
            <nav aria-label="Templates" className="flex flex-col gap-5">
              {groups.map((g) => (
                <section key={g.title} className="flex flex-col gap-1.5">
                  <h2 className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{g.title}</h2>
                  {g.list.map((x) => {
                    const on = t?.key === x.key;
                    return (
                      <button key={x.key} onClick={() => setSel(x.key)} aria-current={on}
                        className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors", on ? "border-brand-100 bg-brand-50" : "border-transparent hover:bg-sunken")}>
                        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold", on ? "bg-brand-600 text-on-brand" : "bg-sunken text-ink-3")}>{numberOf(x.key)}</span>
                        <span className="min-w-0">
                          <span className={cn("block text-sm font-semibold leading-5", on ? "text-brand-700" : "text-ink")}>{x.title}</span>
                          <span className={cn("block text-xs leading-4", on ? "text-brand-700/80" : "text-ink-3")}>{x.category}</span>
                        </span>
                      </button>
                    );
                  })}
                </section>
              ))}
            </nav>

            {t && main && (
              <section aria-label={t.title} className="min-w-0 overflow-hidden rounded-[18px] border border-line bg-surface">
                <div className="flex flex-col gap-6 p-5 md:p-6">
                  <header className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-semibold leading-7">{t.title}</h2>
                      {RISK_TAG[t.risk] && <Tag kind={RISK_TAG[t.risk]!.kind}>{RISK_TAG[t.risk]!.label}</Tag>}
                    </div>
                    <p className="max-w-prose text-sm leading-6 text-ink-2">{t.description}</p>
                  </header>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {t.params.map((p) => {
                      const raw = v[p.key] ?? "";
                      const r = raw ? validateParam(p, raw) : null;
                      return (
                        <label key={p.key} className="flex flex-col gap-1.5">
                          <span className="text-[13px] font-medium text-ink-2">{p.label}</span>
                          <input value={raw} inputMode={p.kind === "text" ? "text" : "numeric"} autoComplete="off" spellCheck={false}
                            onChange={(e) => setValues((s) => ({ ...s, [t.key]: { ...(s[t.key] ?? {}), [p.key]: e.target.value } }))}
                            placeholder={p.example ? `e.g. ${p.example}` : undefined}
                            aria-invalid={r != null && !r.ok}
                            className={cn("min-h-11 rounded-lg border bg-surface px-3.5 text-sm outline-none placeholder:text-ink-3 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20", r && !r.ok ? "border-leave" : "border-line-strong")} />
                          {r && !r.ok && <span role="alert" className="text-xs font-medium text-leave">{r.error}</span>}
                        </label>
                      );
                    })}
                  </div>

                  {check && (
                    <div className="flex flex-col gap-3 border-t border-line pt-6">
                      <h3 className="text-sm font-semibold">Check who it hits</h3>
                      <Code>{previewSql(t.checkSql!, t.params, v)}</Code>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <CopyButton text={check.ok ? check.sql : ""} disabled={!check.ok} label="Copy check" />
                        <MetabaseChip />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-3 border-t border-line pt-6">
                    <h3 className="text-sm font-semibold">{isChange ? "Run the change" : "Query"}</h3>
                    <Code>{previewSql(t.sql, t.params, v)}</Code>
                    {t.notes && <p className="text-[13px] leading-5 text-ink-3">{t.notes}</p>}
                  </div>
                </div>

                <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas px-5 py-4 md:px-6">
                  {isChange ? (
                    <label className="flex items-center gap-2.5 text-sm">
                      <input type="checkbox" checked={!!checked[t.key]} onChange={(e) => setChecked((s) => ({ ...s, [t.key]: e.target.checked }))} className="size-4" />
                      <span>I ran the check and it shows the person I expect{t.risk === "delete" ? ", and I saved its result" : ""}</span>
                    </label>
                  ) : <MetabaseChip />}
                  <CopyButton primary text={main.ok ? main.sql : ""} disabled={!main.ok || !confirmed} label="Copy query" />
                </footer>
              </section>
            )}
          </div>
        )}
      </div>
    </>
  );
}
