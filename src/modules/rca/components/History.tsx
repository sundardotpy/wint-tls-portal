"use client";
// The History button and its panel: every saved chat, by date, with search. It loads its own list each time it opens, so the
// page behind it, and an analysis running there, is left alone.
import { useState } from "react";
import { History as HistoryIcon } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SearchInput } from "@/core/ui/SearchInput";
import { SidePanel } from "@/core/ui/SidePanel";
import { groupChats } from "../history";
import type { Chat } from "../queries";
import { ChatRows } from "./ChatRows";

export function History({ current, busy, onArchived }: { current: number | null; busy: boolean; onArchived: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  const load = async () => {
    setFailed(false);
    const r = await fetch("/api/rca/sessions").catch(() => null);
    const list = r?.ok ? ((await r.json().catch(() => null)) as { chats: Chat[] } | null)?.chats : null;
    if (list) setChats(list);
    else setFailed(true);
  };
  const show = () => { setQuery(""); setChats(null); setOpen(true); void load(); };
  const groups = groupChats(chats ?? [], query);

  return (
    <>
      <Button variant="outline" size="sm" onClick={show}><HistoryIcon />History</Button>
      <SidePanel open={open} onClose={() => setOpen(false)} title="History">
        <SearchInput value={query} onChange={setQuery} label="Search by title or chat number" />
        {busy && <Alert role="status" variant="warning">An analysis is running. Opening another chat stops it.</Alert>}
        {failed ? (
          <Alert variant="destructive" className="items-center justify-between">Your chats could not be loaded.<Button variant="outline" size="sm" onClick={() => void load()}>Try again</Button></Alert>
        ) : !chats ? (
          <div role="status" aria-label="Loading your chats" className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
        ) : groups.length ? groups.map((g) => (
          <section key={g.title}>
            <h3 className="mb-2 text-xs font-semibold text-ink-2">{g.title}</h3>
            <ChatRows chats={g.chats} current={current}
              onPick={(c, e) => {
                if (c.id === current && !e.metaKey && !e.ctrlKey) e.preventDefault(); // already on screen
                setOpen(false);
              }}
              onArchived={(id) => { setChats((l) => l?.filter((c) => c.id !== id) ?? null); onArchived(id); }} />
          </section>
        )) : <p className="py-8 text-center text-sm text-ink-2">{chats.length ? `Nothing matches “${query.trim()}”.` : "No saved chats yet."}</p>}
      </SidePanel>
    </>
  );
}
