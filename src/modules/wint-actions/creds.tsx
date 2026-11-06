"use client";
// The TL's Wint agent ID and auth code: kept only in this browser (never on the server), edited in Settings > Wint auth code
// or on the Actions page until one is saved. An event keeps every open copy in step when it changes.

import { useEffect, useState } from "react";
import { Button } from "@/core/ui/Button";

export type Creds = { agentId: string; token: string };
const keyFor = (user: string) => `wtl-wint-auth:${user}`;
const CHANGED = "wtl:wint-creds";
const read = (user: string): Creds | null => { try { const raw = localStorage.getItem(keyFor(user)); return raw ? (JSON.parse(raw) as Creds) : null; } catch { return null; } };

export function useCreds(user: string) {
  const [creds, setCreds] = useState<Creds | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const sync = () => setCreds(read(user));
    sync(); setReady(true);
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, [user]);
  const write = (c: Creds | null) => {
    try { if (c) localStorage.setItem(keyFor(user), JSON.stringify(c)); else localStorage.removeItem(keyFor(user)); } catch { /* private window: it lasts until the page closes */ }
    setCreds(c); window.dispatchEvent(new Event(CHANGED));
  };
  return { creds, ready, save: (c: Creds) => write(c), clear: () => write(null) };
}

const input = "min-h-11 w-full rounded-[14px] border border-line bg-surface px-3.5 text-base outline-none focus:border-ink md:text-sm";

/** Add or replace the agent ID and auth code; once saved, shows them with Change and Remove. */
export function CredsForm({ creds, ready, save, clear }: ReturnType<typeof useCreds>) {
  const [editing, setEditing] = useState(false);
  const [agentId, setAgentId] = useState(""), [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!ready) return <div className="h-[76px]" aria-hidden />;
  if (creds && !editing) return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="mr-auto text-[13px] text-ink-2">Agent <b className="font-semibold text-ink">{creds.agentId}</b>, auth code ending <b className="font-semibold text-ink">{creds.token.slice(-4)}</b></p>
      <Button onClick={() => { setAgentId(creds.agentId); setEditing(true); }}>Change</Button>
      <Button onClick={() => { if (window.confirm("Remove your agent ID and auth code from this browser?")) clear(); }}>Remove</Button>
    </div>
  );
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (!/^\d{1,9}$/.test(agentId.trim())) return setError("The agent ID is a number.");
      if (!token.trim() || /\s/.test(token.trim())) return setError("Paste the whole auth code, with no spaces.");
      setError(null); save({ agentId: agentId.trim(), token: token.trim() }); setEditing(false); setToken("");
    }}>
      <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:items-end">
        <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-ink-2">Agent ID</span><input value={agentId} onChange={(e) => setAgentId(e.target.value)} inputMode="numeric" autoComplete="off" className={input} /></label>
        <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-ink-2">Auth code</span><input value={token} onChange={(e) => setToken(e.target.value)} type="password" autoComplete="off" spellCheck={false} className={input} /></label>
        <div className="flex gap-2"><Button variant="primary">Save</Button>{creds && <Button type="button" onClick={() => { setEditing(false); setToken(""); }}>Cancel</Button>}</div>
      </div>
      {error && <p role="alert" className="text-[13px] font-medium text-leave">{error}</p>}
    </form>
  );
}
