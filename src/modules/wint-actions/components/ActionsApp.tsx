"use client";
// The Actions page: the TL's agent ID and auth code (kept only in this browser), a switch between the four groups, and one card per action.

import { useEffect, useState } from "react";
import { Button } from "@/core/ui/Button";
import { cn } from "@/core/ui/cn";
import { NavSegmented } from "@/core/ui/Segmented";
import { ACTIONS, GROUPS, confirmMatches, lowerFirst, validateFields, type ActionDef, type Group } from "../registry";

type Creds = { agentId: string; token: string };
const input = "min-h-11 w-full rounded-[14px] border border-line bg-surface px-3.5 text-base outline-none focus:border-ink md:text-sm";
const keyFor = (user: string) => `wtl-wint-auth:${user}`;

function useCreds(user: string) {
  const [creds, setCreds] = useState<Creds | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(keyFor(user)); setCreds(raw ? (JSON.parse(raw) as Creds) : null); } catch { setCreds(null); }
    setReady(true);
  }, [user]);
  const save = (c: Creds) => { try { localStorage.setItem(keyFor(user), JSON.stringify(c)); } catch { /* private window: it lasts until the page closes */ } setCreds(c); };
  const clear = () => { try { localStorage.removeItem(keyFor(user)); } catch { /* nothing saved */ } setCreds(null); };
  return { creds, ready, save, clear };
}

function CredentialsCard({ creds, ready, save, clear }: ReturnType<typeof useCreds>) {
  const [editing, setEditing] = useState(false);
  const [agentId, setAgentId] = useState(""), [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  if (!ready) return <div className="h-[76px] rounded-[22px] border border-line bg-surface" aria-hidden />;
  const showForm = !creds || editing;
  return (
    <section aria-label="Your Wint credentials" className="rounded-[22px] border border-line bg-surface p-5">
      {showForm ? (
        <form className="flex flex-col gap-3" onSubmit={(e) => {
          e.preventDefault();
          if (!/^\d{1,9}$/.test(agentId.trim())) return setError("The agent ID is a number.");
          if (!token.trim() || /\s/.test(token.trim())) return setError("Paste the whole auth code, with no spaces.");
          setError(null); save({ agentId: agentId.trim(), token: token.trim() }); setEditing(false); setToken("");
        }}>
          <div>
            <h2 className="text-[16px] font-semibold">Add your agent ID and auth code</h2>
            <p className="mt-1 text-[13px] leading-5 text-ink-2">Each TL uses their own. They are saved only in this browser, are sent with each action, and are never stored by the portal. If an action says your code was rejected, paste a new one here.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:items-end">
            <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-ink-2">Agent ID</span><input value={agentId} onChange={(e) => setAgentId(e.target.value)} inputMode="numeric" autoComplete="off" className={input} /></label>
            <label className="flex flex-col gap-1.5"><span className="text-xs font-semibold text-ink-2">Auth code</span><input value={token} onChange={(e) => setToken(e.target.value)} type="password" autoComplete="off" spellCheck={false} className={input} /></label>
            <div className="flex gap-2"><Button variant="primary">Save</Button>{creds && <Button type="button" onClick={() => { setEditing(false); setToken(""); }}>Cancel</Button>}</div>
          </div>
          {error && <p role="alert" className="text-[13px] font-medium text-leave">{error}</p>}
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="mr-auto">
            <h2 className="text-[16px] font-semibold">Ready to run</h2>
            <p className="mt-0.5 text-[13px] text-ink-2">Agent {creds.agentId}, auth code ending {creds.token.slice(-4)}. Saved in this browser only.</p>
          </div>
          <Button onClick={() => { setAgentId(creds.agentId); setEditing(true); }}>Change</Button>
          <Button onClick={() => { if (window.confirm("Remove your agent ID and auth code from this browser?")) clear(); }}>Remove</Button>
        </div>
      )}
    </section>
  );
}

type Result = { ok: boolean; headline: string; text?: string; fileUrl?: string; fileName?: string; /** A report link Wint gave us: download it now and copy it. */ report?: boolean };

/** Reports come back as {reportUrl}, a signed download link. Only follow an https link on Amazon's storage. */
function reportLink(j: unknown): URL | null {
  const u = (j as { reportUrl?: unknown } | null)?.reportUrl;
  if (typeof u !== "string") return null;
  try { const url = new URL(u); return url.protocol === "https:" && /\.amazonaws\.com$/.test(url.hostname) ? url : null; } catch { return null; }
}

const WHY: Record<number, string> = { 401: "Wint did not accept your auth code. It may have expired: paste a new one above.", 403: "Wint did not allow this for your agent ID or auth code.", 404: "Wint could not find that. Check the ID.", 400: "Wint refused the request.", 422: "Wint refused the request." };

async function run(def: ActionDef, values: Record<string, string>, confirm: string, creds: Creds): Promise<Result> {
  let res: Response;
  try {
    res = await fetch("/api/wint/run", {
      method: "POST", headers: { "Content-Type": "application/json", "x-wint-agent": creds.agentId, "x-wint-token": creds.token },
      body: JSON.stringify({ action: def.key, fields: values, confirm }),
    });
  } catch {
    return { ok: false, headline: "Could not reach the portal. Check your connection." };
  }
  if (res.headers.get("x-wint-upstream") !== "1") {
    const e = (await res.json().catch(() => null)) as { error?: string } | null;
    return { ok: false, headline: e?.error ?? `The portal said ${res.status}.` };
  }
  const status = Number(res.headers.get("x-wint-status")), ok = status >= 200 && status < 300, type = res.headers.get("content-type") ?? "";
  if (/json|text/.test(type) || status === 204) {
    const raw = status === 204 ? "" : await res.text();
    let text = raw, said = "";
    try {
      const j = JSON.parse(raw), link = ok ? reportLink(j) : null;
      if (link) return { ok, headline: "Report downloading.", fileUrl: link.href, fileName: decodeURIComponent(link.pathname.split("/").pop() ?? "report"), report: true };
      text = JSON.stringify(j, null, 2); if (!ok && typeof j?.message === "string") said = ` "${j.message}"`; } catch { /* not JSON: show as it came */ }
    return { ok, headline: ok ? `Done (${status})` : `Wint said ${status}.${said} ${WHY[status] ?? ""}`.trim(), text: text.slice(0, 20_000) || undefined };
  }
  const headline = ok ? `Done (${status})` : `Wint said ${status}. ${WHY[status] ?? ""}`.trim();
  const blob = await res.blob();
  const ext = type.includes("pdf") ? "pdf" : type.includes("sheet") || type.includes("excel") ? "xlsx" : type.includes("csv") ? "csv" : "bin";
  const name = /filename="?([^";]+)"?/i.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `${def.key}-${values[def.target]}.${ext}`;
  return { ok, headline: ok ? `Done (${status}). The file is ready.` : headline, fileUrl: URL.createObjectURL(blob), fileName: name };
}

function ActionCard({ def, creds, onCopied }: { def: ActionDef; creds: Creds | null; onCopied: (ok: boolean) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const change = def.confirm !== undefined;
  const valid = validateFields(def, vals);
  const confirmField = def.fields.find((f) => f.key === def.confirm);
  const ready = Boolean(creds) && valid.ok && (!change || confirmMatches(def, valid.values, confirm));
  const set = (k: string, v: string) => { setVals({ ...vals, [k]: v }); setRes(null); };

  return (
    <section className="flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-5">
      <header>
        <h3 className="text-[15px] font-semibold">{def.label}</h3>
        <p className="mt-0.5 text-[13px] leading-5 text-ink-2">{def.blurb}</p>
      </header>
      <form className="flex flex-col gap-3" onSubmit={async (e) => {
        e.preventDefault();
        if (!ready || !creds || busy) return;
        setBusy(true); setRes(null);
        const r = await run(def, vals, confirm, creds);
        if (r.report && r.fileUrl) {
          const a = document.createElement("a"); a.href = r.fileUrl; a.rel = "noopener"; a.click();
        } else if (change && valid.ok) {
          // A line to paste into the ticket: "2300272 Nominee reset successful".
          const copied = await navigator.clipboard?.writeText(`${valid.values[def.target]} ${def.label} ${r.ok ? "successful" : "failed"}`).then(() => true, () => false);
          if (copied) { r.headline += " Copied to clipboard."; onCopied(r.ok); }
        }
        setRes(r);
        setBusy(false); setConfirm("");
      }}>
        <div className="grid gap-3 sm:grid-cols-2">
          {def.fields.map((f) => (
            <label key={f.key} className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink-2">{f.label}</span>
              <input value={vals[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} autoComplete="off" spellCheck={false}
                inputMode={f.kind === "text" || f.kind === "email" ? undefined : "numeric"} className={input} />
            </label>
          ))}
        </div>
        {change && confirmField && (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-leave">This changes the customer&apos;s data. Retype the {lowerFirst(confirmField.label)} to confirm.</span>
            <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" spellCheck={false} aria-label={`Retype the ${lowerFirst(confirmField.label)} to confirm`} className={input} />
          </label>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={!ready || busy} className={cn(change && "bg-leave text-on-brand")}>{busy ? "Running…" : change ? `Run ${def.label.toLowerCase()}` : `Get ${def.label.toLowerCase()}`}</Button>
          {!creds && <span className="text-[12px] text-ink-3">Add your agent ID and auth code above first.</span>}
        </div>
      </form>
      {res && (
        <div role="status" className={cn("rounded-[14px] px-3.5 py-2.5 text-[13px]", res.ok ? "bg-brand-50 text-brand-700" : "bg-leave-bg text-leave")}>
          <p className="font-medium">{res.headline}</p>
          {res.fileUrl && <a href={res.fileUrl} download={res.fileName} rel="noopener" className="mt-2 inline-block break-all font-semibold underline">{res.report ? "Download again" : "Download"} {res.fileName}</a>}
          {res.text && <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-[10px] bg-surface p-3 font-mono text-[12px] leading-5 text-ink">{res.text}</pre>}
        </div>
      )}
    </section>
  );
}

export function ActionsApp({ user, group }: { user: string; group: Group }) {
  const creds = useCreds(user);
  const [toast, setToast] = useState<{ ok: boolean; n: number } | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); }, [toast]);
  return (
    <div className="flex flex-col gap-6 px-5 pb-16 md:px-8">
      <header className="pt-4 md:pt-5">
        <h1 className="display text-[48px] md:text-[44px]">Actions</h1>
        <p className="mt-1 text-[13px] text-ink-2">The usual Wint admin actions, run with your own agent ID and auth code. Every change is logged.</p>
      </header>
      <CredentialsCard {...creds} />
      <NavSegmented label="Action groups" value={group} items={GROUPS.map((g) => ({ value: g.key, label: g.label, href: `/actions?group=${g.key}` }))} />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {ACTIONS.filter((a) => a.group === group).map((a) => <ActionCard key={a.key} def={a} creds={creds.creds} onCopied={(ok) => setToast((t) => ({ ok, n: (t?.n ?? 0) + 1 }))} />)}
      </div>
      {/* Silent: no sound, no system notification. Above the phone tab bar. */}
      {toast && (
        <div key={toast.n} role="status" className="pointer-events-none fixed bottom-24 right-4 z-50 rounded-[14px] border border-line bg-surface px-4 py-3 text-[13px] font-medium shadow-lg md:bottom-6 md:right-6">
          {toast.ok ? "Success" : "Failure"} response copied to clipboard
        </div>
      )}
    </div>
  );
}
