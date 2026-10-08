"use client";
// The SQL repo screen: numbered list, search, parameter form, check step, and the copy buttons. Changes are grouped as
// queries to run with Shashank.

import { useMemo, useState, useSyncExternalStore } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, Check, ChevronRight, Copy, ExternalLink, Search, X } from "lucide-react";
import { matchesQuery } from "../search";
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

// Below Tailwind's lg breakpoint (1024px: phones, tablets and narrow windows) a query opens in a sheet, because the
// list and the form do not both fit side by side. From lg up the form sits next to the list.
const COMPACT = "(max-width: 1023px)";
function useIsCompact() {
  return useSyncExternalStore(
    (onChange) => { const m = window.matchMedia(COMPACT); m.addEventListener("change", onChange); return () => m.removeEventListener("change", onChange); },
    () => window.matchMedia(COMPACT).matches,
    () => false, // the server renders the desktop layout
  );
}

function CopyButton({ text, disabled, label, primary, className }: { text: string; disabled: boolean; label: string; primary?: boolean; className?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove();
    }
    setDone(true); setTimeout(() => setDone(false), 1800);
  }
  return (
    <button type="button" onClick={copy} disabled={disabled}
      className={cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-10",
        primary ? "bg-brand-600 text-on-brand hover:bg-brand-700" : "border border-line-strong bg-surface hover:bg-sunken", className)}>
      {done ? <Check className="size-4" /> : <Copy className="size-4" />}{done ? "Copied" : label}
    </button>
  );
}

function MetabaseChip({ className }: { className?: string }) {
  return (
    <a href={DB_CONSOLE_URL} target="_blank" rel="noopener noreferrer"
      className={cn("inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 px-4 text-sm font-semibold leading-5 text-brand-700 transition-colors hover:bg-brand-100 lg:min-h-10", className)}>
      Open Metabase <ExternalLink className="size-3.5" />
    </a>
  );
}

function Code({ children }: { children: string }) {
  return <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-canvas p-4 font-mono text-[13px] leading-6 text-ink">{children}</pre>;
}

export function SqlBuilder({ templates, problems, loadError }: { templates: SqlTemplate[]; problems: { key: string; problems: string[] }[]; loadError: string | null }) {
  const phone = useIsCompact();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(templates[0]?.key ?? "");
  const [open, setOpen] = useState(false); // phone only: is the sheet showing
  const [values, setValues] = useState<Record<string, Values>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  // Changes first, then lookups. Inside each, related queries sit together by category (A to Z); the sort is stable,
  // so queries keep their own order within a category. A query keeps its number whatever the search shows.
  const ordered = useMemo(() => {
    const byCategory = (list: SqlTemplate[]) => [...list].sort((a, b) => a.category.localeCompare(b.category));
    return [...byCategory(templates.filter((x) => x.risk !== "read")), ...byCategory(templates.filter((x) => x.risk === "read"))];
  }, [templates]);
  const numberOf = (key: string) => ordered.findIndex((x) => x.key === key) + 1;

  const visible = useMemo(() => {
    if (!q.trim()) return ordered;
    return ordered.filter((x) => matchesQuery(q, `${x.title} ${x.description} ${x.category} ${x.key}`, x.sql));
  }, [ordered, q]);
  const withCategories = (list: SqlTemplate[]) => {
    const m = new Map<string, SqlTemplate[]>();
    for (const x of list) m.set(x.category, [...(m.get(x.category) ?? []), x]);
    return [...m.entries()].map(([name, items]) => ({ name, items }));
  };
  const groups = [
    { title: GROUP_CHANGE, categories: withCategories(visible.filter((x) => x.risk !== "read")) },
    { title: GROUP_LOOKUP, categories: withCategories(visible.filter((x) => x.risk === "read")) },
  ].filter((g) => g.categories.length > 0);

  const t = visible.find((x) => x.key === sel) ?? visible[0] ?? null; // if the open query is searched away, show the first match
  const v = (t && values[t.key]) || {};
  const main = t ? render(t.sql, t.params, v) : null;
  const check = t?.checkSql ? render(t.checkSql, t.params, v, { allowUnused: true }) : null;
  const isChange = t != null && t.risk !== "read";
  const confirmed = !isChange || !!(t && checked[t.key]);

  // The form for the selected query. Same content on both layouts; only the frame around it differs.
  const card = t && main ? (
    <section aria-label={t.title} className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden bg-surface", phone ? "flex-1" : "rounded-[18px] border border-line")}>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5 lg:p-6">
        <header className="flex flex-col gap-2">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
              {phone
                ? <Dialog.Title className="text-lg font-semibold leading-7">{t.title}</Dialog.Title>
                : <h2 className="text-lg font-semibold leading-7">{t.title}</h2>}
              {RISK_TAG[t.risk] && <Tag kind={RISK_TAG[t.risk]!.kind}>{RISK_TAG[t.risk]!.label}</Tag>}
            </div>
            {phone && <Dialog.Close aria-label="Close" className="-mr-1.5 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-sunken"><X className="size-5" /></Dialog.Close>}
          </div>
          <p className="max-w-prose text-sm leading-6 text-ink-2">{t.description}</p>
        </header>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {t.params.map((p) => {
            const raw = v[p.key] ?? "";
            const r = raw ? validateParam(p, raw) : null;
            return (
              <label key={p.key} className="flex flex-col gap-1.5">
                <span className="text-[13px] font-medium text-ink-2">{p.label}</span>
                <input value={raw} inputMode={p.kind === "text" ? "text" : "numeric"} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                  onChange={(e) => setValues((s) => ({ ...s, [t.key]: { ...(s[t.key] ?? {}), [p.key]: e.target.value } }))}
                  placeholder={p.example ? `e.g. ${p.example}` : undefined}
                  aria-invalid={r != null && !r.ok}
                  className={cn("min-h-12 rounded-lg border bg-surface px-3.5 text-base outline-none placeholder:text-ink-3 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 lg:min-h-11 lg:text-sm", r && !r.ok ? "border-leave" : "border-line-strong")} />
                {r && !r.ok && <span role="alert" className="text-xs font-medium text-leave">{r.error}</span>}
              </label>
            );
          })}
        </div>

        {check && (
          <div className="flex flex-col gap-3 border-t border-line pt-6">
            <h3 className="text-sm font-semibold">Check who it hits</h3>
            <Code>{previewSql(t.checkSql!, t.params, v)}</Code>
            <div className="grid grid-cols-2 gap-2.5 lg:flex lg:flex-wrap lg:items-center">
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

      <footer className="flex shrink-0 flex-col gap-3 border-t border-line bg-canvas px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:px-6 lg:pb-4">
        {isChange && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={!!checked[t.key]} onChange={(e) => setChecked((s) => ({ ...s, [t.key]: e.target.checked }))} className="check size-5 shrink-0 lg:size-[18px]" />
            <span>I ran the check and it shows the person I expect{t.risk === "delete" ? ", and I saved its result" : ""}</span>
          </label>
        )}
        <div className={cn("flex items-center gap-2.5", isChange ? "lg:ml-auto" : "w-full lg:justify-between")}>
          {!isChange && <MetabaseChip className="flex-1 lg:flex-none" />}
          <CopyButton primary text={main.ok ? main.sql : ""} disabled={!main.ok || !confirmed} label="Copy query" className={isChange ? "w-full lg:w-auto" : "flex-1 lg:flex-none"} />
        </div>
      </footer>
    </section>
  ) : null;

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 pb-2 pt-4 lg:px-8 lg:pt-5">
        <div className="mr-auto min-w-0 flex-1">
          <h1 className="display text-[48px] lg:text-[44px]">SQL repo</h1>
          <p className="mt-1 truncate text-[13px] text-ink-2">Query templates for fixing and checking customer data</p>
        </div>
        <label className="relative order-3 block w-full lg:order-none lg:w-80 lg:shrink-0">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search queries" aria-label="Search queries" enterKeyHint="search"
            className="min-h-11 w-full rounded-[16px] border border-line bg-surface pl-9 pr-3 text-base outline-none focus:border-ink lg:min-h-10 lg:text-sm" />
        </label>
      </header>

      <div className="flex flex-col gap-4 px-4 pb-6 pt-4 lg:h-[calc(100dvh-200px)] lg:overflow-hidden lg:px-8 lg:pb-6 lg:pt-5">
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
          <div className="grid grid-cols-1 gap-5 lg:min-h-0 lg:flex-1 lg:grid-cols-[320px_1fr] lg:grid-rows-[minmax(0,1fr)]">
            <nav aria-label="Templates" className="flex flex-col gap-5 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
              {groups.map((g) => (
                <section key={g.title} className="flex flex-col gap-3">
                  <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-ink-3">{g.title}</h2>
                  {g.categories.map((c) => (
                    <div key={c.name} className="flex flex-col gap-0.5">
                      <h3 className="px-1 pb-1 text-xs font-semibold text-ink-2">{c.name}</h3>
                      {c.items.map((x) => {
                        const on = !phone && t?.key === x.key;
                        return (
                          <button key={x.key} onClick={() => { setSel(x.key); setOpen(true); }} aria-current={on}
                            className={cn("flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-600 lg:min-h-0", on ? "border-brand-100 bg-brand-50" : "border-transparent hover:bg-sunken active:bg-sunken")}>
                            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", on ? "bg-brand-600 text-on-brand" : "bg-sunken text-ink-3")}>{numberOf(x.key)}</span>
                            <span className={cn("min-w-0 flex-1 text-sm font-medium leading-5", on ? "text-brand-700" : "text-ink")}>{x.title}</span>
                            <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-3 lg:hidden" />
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </section>
              ))}
            </nav>

            {!phone && card}
          </div>
        )}
      </div>

      {phone && (
        <Dialog.Root open={open && !!t} onOpenChange={setOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-[#0f1a16]/40" />
            <Dialog.Content aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[92dvh] w-full max-w-[640px] flex-col rounded-t-[20px] bg-surface outline-none">
              <div className="flex shrink-0 justify-center pt-2.5"><span className="h-1 w-10 rounded bg-line-strong" /></div>
              {card}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}
