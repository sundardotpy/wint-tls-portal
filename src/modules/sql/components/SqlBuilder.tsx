"use client";
// The SQL repo screen: numbered list, search, parameter form, check step, and the copy buttons. Changes are grouped as
// queries to run with Shashank.

import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Item } from "@/components/ui/item";
import { Checkbox } from "@/components/ui/checkbox";
import { useMemo, useState, useSyncExternalStore } from "react";
import { AlertTriangle, Check, ChevronRight, Copy, ExternalLink } from "lucide-react";
import { matchesQuery } from "../search";
import { Tag, type TagKind } from "@/core/ui/Tag";
import { cn } from "cn";
import { DB_CONSOLE_URL, GROUP_CHANGE, GROUP_LOOKUP } from "../config";
import { previewSql, render, validateParam, type Values } from "../render";
import type { Risk, SqlTemplate } from "../types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useCopy } from "@/core/ui/copy";
import { SearchInput } from "@/core/ui/SearchInput";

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
  const { copied, copy } = useCopy();
  return (
    <Button type="button" variant={primary ? "default" : "outline"} onClick={() => void copy(text)} disabled={disabled} className={className}>
      {copied ? <Check /> : <Copy />}{copied ? "Copied" : label}
    </Button>
  );
}

function MetabaseLink({ className }: { className?: string }) {
  return <Button variant="outline" asChild className={className}><a href={DB_CONSOLE_URL} target="_blank" rel="noopener noreferrer">Open Metabase <ExternalLink /></a></Button>;
}

function Code({ children }: { children: string }) {
  return <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-canvas p-4 font-mono text-[13px] leading-6 text-ink">{children}</pre>;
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
    <Card asChild className={cn("min-h-0 min-w-0 gap-0 overflow-hidden py-0", phone && "flex-1 rounded-none border-0")}><section aria-label={t.title}>
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5 lg:p-6">
        <header className="flex flex-col gap-2">
          <div className={cn("flex items-start gap-3", phone && "pr-10")}>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1.5">
              {phone
                ? <SheetTitle className="text-lg font-semibold leading-7">{t.title}</SheetTitle>
                : <h2 className="text-lg font-semibold leading-7">{t.title}</h2>}
              {RISK_TAG[t.risk] && <Tag kind={RISK_TAG[t.risk]!.kind}>{RISK_TAG[t.risk]!.label}</Tag>}
            </div>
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
                <Input value={raw} inputMode={p.kind === "text" ? "text" : "numeric"} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                  onChange={(e) => setValues((s) => ({ ...s, [t.key]: { ...(s[t.key] ?? {}), [p.key]: e.target.value } }))}
                  placeholder={p.example ? `e.g. ${p.example}` : undefined}
                  aria-invalid={r != null && !r.ok} />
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
              <MetabaseLink />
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
            <Checkbox checked={!!checked[t.key]} onCheckedChange={(v) => setChecked((s) => ({ ...s, [t.key]: v === true }))} />
            <span>I ran the check and it shows the person I expect{t.risk === "delete" ? ", and I saved its result" : ""}</span>
          </label>
        )}
        <div className={cn("flex items-center gap-2.5", isChange ? "lg:ml-auto" : "w-full lg:justify-between")}>
          {!isChange && <MetabaseLink className="flex-1 lg:flex-none" />}
          <CopyButton primary text={main.ok ? main.sql : ""} disabled={!main.ok || !confirmed} label="Copy query" className={isChange ? "w-full lg:w-auto" : "flex-1 lg:flex-none"} />
        </div>
      </footer>
    </section></Card>
  ) : null;

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 pb-2 pt-4 lg:px-8 lg:pt-5">
        <div className="mr-auto min-w-0 flex-1">
          <h1 className="display text-[48px] lg:text-[44px]">SQL repo</h1>
        </div>
        <SearchInput value={q} onChange={setQ} label="Search queries" className="order-3 w-full lg:order-none lg:w-80 lg:shrink-0" />
      </header>

      <div className="flex flex-col gap-4 px-4 pb-6 pt-4 lg:h-[calc(100dvh-200px)] lg:overflow-hidden lg:px-8 lg:pb-6 lg:pt-5">
        {loadError && <Alert variant="destructive">{loadError} (has the SQL templates migration been applied?)</Alert>}
        {problems.length > 0 && (
          <Alert variant="warning"><div>
            <p className="flex items-center gap-2"><AlertTriangle className="size-4 shrink-0" />{problems.length} template{problems.length === 1 ? " is" : "s are"} hidden because they failed a safety check:</p>
            <ul className="mt-1 list-disc pl-9 font-normal">{problems.map((p) => <li key={p.key}><b>{p.key}</b>: {p.problems.join("; ")}</li>)}</ul>
          </div></Alert>
        )}

        {templates.length === 0 && !loadError ? (
          <Empty>No templates yet.</Empty>
        ) : visible.length === 0 ? (
          <Empty>No queries match “{q}”.</Empty>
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
                          <Item key={x.key} asChild size="sm" className={cn("min-h-12 gap-3 lg:min-h-0", on && "border-brand-100 bg-brand-50 [button]:hover:bg-brand-50")}><button type="button" onClick={() => { setSel(x.key); setOpen(true); }} aria-current={on}>
                            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", on ? "bg-brand-600 text-on-brand" : "bg-sunken text-ink-3")}>{numberOf(x.key)}</span>
                            <span className={cn("min-w-0 flex-1 text-sm font-medium leading-5", on ? "text-brand-700" : "text-ink")}>{x.title}</span>
                            <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-3 lg:hidden" />
                          </button></Item>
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
        <Sheet open={open && !!t} onOpenChange={setOpen}>
          <SheetContent side="bottom" aria-describedby={undefined} className="h-[92dvh]">{card}</SheetContent>
        </Sheet>
      )}
    </>
  );
}
