"use client";
// Tools page: searchable collections of sheets, docs, drives and websites. In the portal a TL can add a link, and remove the ones added that way.

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Item } from "@/components/ui/item";
import { useMemo, useState, useTransition } from "react";
import { ArrowUpRight, BookOpen, Folder, Globe, Link2Off, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OptionSelect } from "@/core/ui/OptionSelect";
import { addTool, removeTool } from "../actions";
import { Input } from "@/components/ui/input";
import { cn } from "cn";
import { Segmented } from "@/core/ui/Segmented";
import type { Tool, ToolCollection, ToolKind } from "../types";
import { SearchInput } from "@/core/ui/SearchInput";
import { ConfirmButton } from "@/core/ui/ConfirmButton";

const KIND_LABEL: Record<ToolKind, string> = { website: "Website", sheet: "Google Sheet", doc: "Google Doc", drive: "Google Drive" };

/** "docs.google.com" reads as the file type; everything else shows its domain. */
function subtitle(t: Tool) {
  if (t.soon) return "Coming soon";
  if (!t.url) return "Link missing";
  if (t.kind !== "website") return KIND_LABEL[t.kind];
  try { return new URL(t.url).hostname.replace(/^www\./, ""); } catch { return KIND_LABEL[t.kind]; }
}

function ToolIcon({ tool }: { tool: Tool }) {
  return (
    <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sunken">
      {tool.icon
        // eslint-disable-next-line @next/next/no-img-element -- small local icons; no optimisation needed
        ? <img src={`/tool-icons/${tool.icon}.png`} alt="" width={44} height={44} loading="lazy" className="size-full object-contain p-1" />
        : tool.soon ? <BookOpen className="size-5 text-ink-3" /> : <Globe className="size-5 text-ink-3" />}
    </span>
  );
}

function ToolRow({ tool, editable }: { tool: Tool; editable?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const row = <ToolLink tool={tool} />;
  if (!editable || !tool.addedBy) return row;
  return (
    <div className="group/row relative">
      {row}
      <ConfirmButton variant="ghost" size="icon" danger disabled={pending} aria-label={`Remove ${tool.name}`} title={`Remove “${tool.name}” from Tools?`} detail={`Added by ${tool.addedBy}.`} action="Remove"
        onConfirm={() => start(async () => { const r = await removeTool(tool.id); setError(r.ok ? "" : r.error); })}
        className="absolute right-10 top-1/2 size-8 -translate-y-1/2 text-ink-3 opacity-0 hover:text-leave focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100"><Trash2 /></ConfirmButton>
      {error && <p role="alert" className="px-3 text-xs text-leave">{error}</p>}
    </div>
  );
}

function ToolLink({ tool }: { tool: Tool }) {
  const body = (
    <>
      <ToolIcon tool={tool} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{tool.name}</span>
        <span className={cn("block truncate text-xs", tool.url || tool.soon ? "text-ink-3" : "font-medium text-extra")}>{subtitle(tool)}</span>
      </span>
      {tool.url ? <ArrowUpRight className="size-4 shrink-0 text-ink-3 transition-colors group-hover:text-brand-600" /> : tool.soon ? <Badge variant="secondary">Soon</Badge> : <Link2Off className="size-4 shrink-0 text-extra" />}
    </>
  );
  const cls = "group min-h-[68px] gap-3";
  return tool.url ? (
    <Item asChild size="sm" className={cls}><a href={tool.url} target="_blank" rel="noopener noreferrer">{body}</a></Item>
  ) : (
    <Item size="sm" className={cn(cls, "opacity-80")}>{body}</Item>
  );
}


/** Name, link and collection. Closes itself when the link is added. */
function AddLinkForm({ collections, onDone }: { collections: ToolCollection[]; onDone: () => void }) {
  const [name, setName] = useState(""), [url, setUrl] = useState("");
  const [collectionId, setCollectionId] = useState(String(collections[0]?.id ?? ""));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-3 border-t border-line pt-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_12rem_auto] md:items-end" onSubmit={(e) => {
      e.preventDefault(); setError(null);
      start(async () => { const r = await addTool({ name, url, collectionId: Number(collectionId) }); if (r.ok) onDone(); else setError(r.error); });
    }}>
      <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-ink-2">Name</span><Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} autoFocus /></label>
      <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-ink-2">Link</span><Input value={url} onChange={(e) => setUrl(e.target.value)} required type="url" inputMode="url" placeholder="https://" autoComplete="off" spellCheck={false} /></label>
      <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-ink-2">Collection</span>
        <OptionSelect aria-label="Collection" size="sm" value={collectionId} onChange={setCollectionId} options={collections.map((c) => ({ value: String(c.id), label: c.name }))} /></label>
      <div className="flex gap-2"><Button disabled={pending}>{pending ? "Adding…" : "Add"}</Button><Button variant="outline" type="button" onClick={onDone}>Cancel</Button></div>
      {error && <p role="alert" className="text-[13px] font-medium text-leave md:col-span-4">{error}</p>}
    </form>
  );
}

export function ToolsView({ collections, editable }: { collections: ToolCollection[]; editable?: boolean }) {
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState<number | "all">("all");
  const total = collections.reduce((n, c) => n + c.tools.length, 0);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return collections
      .filter((c) => active === "all" || c.id === active)
      .map((c) => ({ ...c, tools: needle ? c.tools.filter((t) => `${t.name} ${subtitle(t)} ${c.name}`.toLowerCase().includes(needle)) : c.tools }))
      .filter((c) => c.tools.length > 0 || (!needle && active !== "all"));
  }, [collections, q, active]);

  return (
    <div className="flex flex-col gap-4 px-4 pb-8 pt-4 md:gap-5 md:px-6 md:pt-5">
      <Card asChild className="gap-3 px-4 py-3.5 md:px-5 md:py-4"><section>
        <div className="flex flex-wrap items-center gap-3">
          <p className="mr-auto text-[15px] font-semibold">
            {total} tools <span className="font-normal text-ink-3">in {collections.length} collections</span>
          </p>
          {editable && !adding && <Button variant="outline" onClick={() => setAdding(true)}><Plus className="size-4" />Add link</Button>}
          <SearchInput value={q} onChange={setQ} label="Filter tools" className="w-full sm:w-72" />
        </div>
        {adding && <AddLinkForm collections={collections.filter((c) => c.id > 0)} onDone={() => setAdding(false)} />}
          <Segmented label="Collections" value={String(active)} onChange={(v) => setActive(v === "all" ? "all" : Number(v))}
            items={[{ id: "all" as const, name: "All tools", n: total }, ...collections.map((c) => ({ id: c.id, name: c.name, n: c.tools.length }))]
              .map((c) => ({ value: String(c.id), label: <>{c.name}<span className="text-[11px] opacity-60">{c.n}</span></> }))} />
      </section></Card>

      {shown.length === 0 ? (
        <Empty>
          {total === 0 ? "No tools yet." : <>Nothing matches “{q}”.</>}
        </Empty>
      ) : (
        <div className="motion-stagger grid grid-cols-1 items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((c) => (
            <Card key={c.id} asChild className="gap-1 p-3"><section aria-label={c.name}>
              <header className="flex items-center gap-2 px-2 pb-2 pt-1">
                <span className="flex size-8 items-center justify-center rounded-lg bg-brand-50"><Folder className="size-4 text-brand-600" /></span>
                <h2 className="text-sm font-semibold">{c.name}</h2>
                <Badge variant="secondary">{c.tools.length}</Badge>
              </header>
              {c.tools.length === 0 && <p className="px-2 py-3 text-xs text-ink-3">No tools in this collection yet.</p>}
              {c.tools.map((t) => <ToolRow key={t.id} tool={t} editable={editable} />)}
            </section></Card>
          ))}
        </div>
      )}
    </div>
  );
}
