"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, Copy, ShieldAlert } from "lucide-react";
import { Tag, type TagKind } from "@/core/ui/Tag";
import { cn } from "@/core/ui/cn";
import { previewSql, render, validateParam, type Values } from "../render";
import type { Risk, SqlTemplate } from "../types";

const RISK: Record<Risk, { label: string; kind: TagKind }> = {
  read: { label: "Read only", kind: "edited" },
  update: { label: "Changes data", kind: "extra" },
  delete: { label: "Deletes data", kind: "leave" },
};

function CopyButton({ text, disabled, label }: { text: string; disabled: boolean; label: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 1800);
  }
  return (
    <button type="button" onClick={copy} disabled={disabled}
      className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors",
        disabled ? "cursor-not-allowed border-line text-ink-3 opacity-60" : "border-line-strong bg-surface hover:bg-sunken")}>
      {done ? <Check className="size-3.5 text-brand-600" /> : <Copy className="size-3.5" />}{done ? "Copied" : label}
    </button>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-sunken p-3.5 font-mono text-[12.5px] leading-5 text-ink">{children}</pre>;
}

export function SqlBuilder({ templates, problems, loadError }: { templates: SqlTemplate[]; problems: { key: string; problems: string[] }[]; loadError: string | null }) {
  const [sel, setSel] = useState(templates[0]?.key ?? "");
  const [values, setValues] = useState<Record<string, Values>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const t = templates.find((x) => x.key === sel) ?? null;
  const v = (t && values[t.key]) || {};

  const groups = useMemo(() => {
    const m = new Map<string, SqlTemplate[]>();
    for (const x of templates) m.set(x.category, [...(m.get(x.category) ?? []), x]);
    return [...m.entries()];
  }, [templates]);

  const main = t ? render(t.sql, t.params, v) : null;
  const check = t?.checkSql ? render(t.checkSql, t.params, v, { allowUnused: true }) : null;
  const risky = t != null && t.risk !== "read";
  const confirmed = !risky || !!(t && checked[t.key]);

  return (
    <div className="flex flex-col gap-4 px-4 pb-10 pt-4 md:px-8 md:pt-6">
      <p className="flex items-start gap-2.5 rounded-xl border border-brand-100 bg-brand-50 px-4 py-3 text-[13px] font-medium text-brand-700">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" />
        This only builds the SQL. Nothing is run from here. Copy it into the database console yourself, check first, and change one person at a time.
      </p>
      {loadError && <p role="alert" className="rounded-xl bg-leave-bg px-4 py-3 text-sm font-medium text-leave">{loadError} (has the SQL templates migration been applied?)</p>}
      {problems.length > 0 && (
        <div role="alert" className="rounded-xl bg-extra-bg px-4 py-3 text-[13px] font-medium text-extra">
          <p className="flex items-center gap-2"><AlertTriangle className="size-4" />{problems.length} template{problems.length === 1 ? " is" : "s are"} hidden because they failed a safety check:</p>
          <ul className="mt-1 list-disc pl-9 font-normal">{problems.map((p) => <li key={p.key}><b>{p.key}</b>: {p.problems.join("; ")}</li>)}</ul>
        </div>
      )}

      {templates.length === 0 && !loadError ? (
        <p className="rounded-[14px] border border-line bg-surface py-12 text-center text-sm text-ink-3">No templates yet.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[290px_1fr] md:items-start">
          <nav aria-label="Templates" className="flex flex-col gap-4">
            {groups.map(([cat, list]) => (
              <section key={cat} className="flex flex-col gap-1.5">
                <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-3">{cat}</h2>
                {list.map((x) => (
                  <button key={x.key} onClick={() => setSel(x.key)} aria-current={x.key === sel}
                    className={cn("flex flex-col gap-1 rounded-xl border px-3.5 py-3 text-left transition-colors",
                      x.key === sel ? "border-brand-600 bg-brand-50" : "border-line bg-surface hover:bg-sunken")}>
                    <span className="text-[13px] font-semibold">{x.title}</span>
                    <span><Tag kind={RISK[x.risk].kind}>{RISK[x.risk].label}</Tag></span>
                  </button>
                ))}
              </section>
            ))}
          </nav>

          {t && main && (
            <section aria-label={t.title} className="flex min-w-0 flex-col gap-5 rounded-[14px] border border-line bg-surface p-4 md:p-6">
              <header className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-bold">{t.title}</h2><Tag kind={RISK[t.risk].kind}>{RISK[t.risk].label}</Tag></div>
                <p className="text-sm text-ink-2">{t.description}</p>
              </header>

              <div className="flex flex-col gap-3.5">
                {t.params.map((p) => {
                  const raw = v[p.key] ?? "";
                  const r = raw ? validateParam(p, raw) : null;
                  return (
                    <label key={p.key} className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-ink-2">{p.label}</span>
                      <input value={raw} inputMode={p.kind === "text" ? "text" : "numeric"} autoComplete="off" spellCheck={false}
                        onChange={(e) => setValues((s) => ({ ...s, [t.key]: { ...(s[t.key] ?? {}), [p.key]: e.target.value } }))}
                        placeholder={p.example}
                        aria-invalid={r != null && !r.ok}
                        className={cn("min-h-11 rounded-lg border bg-surface px-3 text-sm outline-none focus:border-brand-600", r && !r.ok ? "border-leave" : "border-line")} />
                      {r && !r.ok ? <span role="alert" className="text-xs font-medium text-leave">{r.error}</span> : p.help ? <span className="text-[11px] text-ink-3">{p.help}</span> : null}
                    </label>
                  );
                })}
              </div>

              {check && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2"><h3 className="text-sm font-semibold">1. Check who it hits</h3><span className="ml-auto"><CopyButton text={check.ok ? check.sql : ""} disabled={!check.ok} label="Copy check" /></span></div>
                  <Code>{previewSql(t.checkSql!, t.params, v)}</Code>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2"><h3 className="text-sm font-semibold">{check ? "2. Run the change" : "Query"}</h3><span className="ml-auto"><CopyButton text={main.ok ? main.sql : ""} disabled={!main.ok || !confirmed} label="Copy query" /></span></div>
                <Code>{previewSql(t.sql, t.params, v)}</Code>
                {!main.ok && Object.keys(main.errors).length > 0 && Object.keys(v).length > 0 && <p className="text-xs text-ink-3">Fill in every field to enable copying.</p>}
                {risky && (
                  <label className="flex items-start gap-2.5 rounded-xl bg-canvas px-3.5 py-3 text-[13px]">
                    <input type="checkbox" checked={!!checked[t.key]} onChange={(e) => setChecked((s) => ({ ...s, [t.key]: e.target.checked }))} className="mt-0.5 size-4" />
                    <span>I ran the check and it shows the person I expect{t.risk === "delete" ? ", and I have saved its result" : ""}.</span>
                  </label>
                )}
              </div>

              {t.notes && <p className="rounded-xl bg-extra-bg px-3.5 py-3 text-[13px] font-medium text-extra">{t.notes}</p>}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
