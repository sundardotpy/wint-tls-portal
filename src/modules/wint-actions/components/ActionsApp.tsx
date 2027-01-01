"use client";
// The Actions page: the agent ID and auth code form until one is saved (then it lives in Settings), a switch between the groups, and one card per action.

import { useEffect, useState } from "react";
import { Button } from "@/core/ui/Button";
import { cn } from "@/core/ui/cn";
import { NavSegmented } from "@/core/ui/Segmented";
import { openSettings } from "@/core/shell/settings-events";
import { ACTIONS, GROUPS, validateFields, type ActionDef, type Group } from "../registry";
import { allowedDownloadUrl, downloadHref, downloadLinksFromJson, fileNameFromUrl, linkLabel, type DownloadLink } from "../download";
import { CredsForm, useCreds, type Creds } from "../creds";

/** Shown only until an agent ID and auth code are saved; after that they are changed in Settings > Wint auth code. */
function CredentialsCard(c: ReturnType<typeof useCreds>) {
  if (!c.ready) return <div className="h-[76px] rounded-[22px] border border-line bg-surface" aria-hidden />;
  if (c.creds) return null;
  return (
    <section aria-label="Your Wint credentials" className="flex flex-col gap-3 rounded-[22px] border border-line bg-surface p-5">
      <h2 className="text-[16px] font-semibold">Add your agent ID and auth code</h2>
      <CredsForm {...c} />
    </section>
  );
}

const input = "min-h-11 w-full rounded-[14px] border border-line bg-surface px-3.5 text-base outline-none focus:border-ink md:text-sm";

type Result = { ok: boolean; headline: string; /** Wint refused the auth code: offer to update it. */ authExpired?: boolean; text?: string; fileUrl?: string; fileName?: string; /** A report link Wint gave us: download it now and copy it. */ report?: boolean; links?: DownloadLink[] };

/** Reports come back as {reportUrl}, a signed download link on Amazon's storage. */
function reportLink(j: unknown): URL | null {
  return allowedDownloadUrl((j as { reportUrl?: unknown } | null)?.reportUrl);
}

const WHY: Record<number, string> = { 401: "Your auth code has expired or was not accepted.", 403: "Wint did not allow this for your agent ID or auth code.", 404: "Wint could not find that. Check the ID.", 400: "Wint refused the request.", 422: "Wint refused the request." };

async function run(def: ActionDef, values: Record<string, string>, creds: Creds): Promise<Result> {
  const r = await send(def, values, creds);
  return r.ok ? r : { ...r, authExpired: r.status === 401 };
}

async function send(def: ActionDef, values: Record<string, string>, creds: Creds): Promise<Result & { status?: number }> {
  let res: Response;
  try {
    res = await fetch("/api/wint/run", {
      method: "POST", headers: { "Content-Type": "application/json", "x-wint-agent": creds.agentId, "x-wint-token": creds.token },
      body: JSON.stringify({ action: def.key, fields: values }),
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
    let text = raw, said = "", links: DownloadLink[] = [];
    try {
      const j = JSON.parse(raw), link = ok ? reportLink(j) : null;
      if (link) return { ok, headline: "Report downloading.", fileUrl: link.href, fileName: fileNameFromUrl(link, "report"), report: true };
      if (ok) links = downloadLinksFromJson(j);
      text = JSON.stringify(j, null, 2); if (!ok && typeof j?.message === "string") said = ` "${j.message}"`; } catch { /* not JSON: show as it came */ }
    return { ok, status, headline: ok ? `Done (${status})` : `Wint said ${status}.${said} ${WHY[status] ?? ""}`.trim(), text: text.slice(0, 20_000) || undefined, links: links.length ? links : undefined };
  }
  const headline = ok ? `Done (${status})` : `Wint said ${status}. ${WHY[status] ?? ""}`.trim();
  const blob = await res.blob();
  const ext = type.includes("pdf") ? "pdf" : type.includes("sheet") || type.includes("excel") ? "xlsx" : type.includes("csv") ? "csv" : "bin";
  const name = /filename="?([^";]+)"?/i.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `${def.key}-${values[def.target]}.${ext}`;
  return { ok, status, headline: ok ? `Done (${status}). The file is ready.` : headline, fileUrl: URL.createObjectURL(blob), fileName: name };
}

function ActionCard({ def, creds, onCopied }: { def: ActionDef; creds: Creds | null; onCopied: (ok: boolean) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const change = Boolean(def.changes);
  const valid = validateFields(def, vals);
  const ready = Boolean(creds) && valid.ok;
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
        const r = await run(def, vals, creds);
        if (r.report && r.fileUrl) {
          const a = document.createElement("a"); a.href = r.fileUrl; a.rel = "noopener"; a.click();
        } else if (change && valid.ok) {
          // A line to paste into the ticket: "2300272 Nominee reset successful".
          const copied = await navigator.clipboard?.writeText(`${valid.values[def.target]} ${def.label} ${r.ok ? "successful" : "failed"}`).then(() => true, () => false);
          if (copied) { r.headline += " Copied to clipboard."; onCopied(r.ok); }
        }
        setRes(r);
        setBusy(false);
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
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={!ready || busy} className={cn(change && "bg-leave text-on-brand")}>{busy ? "Running…" : change ? `Run ${def.label.toLowerCase()}` : `Get ${def.label.toLowerCase()}`}</Button>
          {!creds && <span className="text-[12px] text-ink-3">Add your auth code first.</span>}
        </div>
      </form>
      {res && (
        <div role="status" className={cn("rounded-[14px] px-3.5 py-2.5 text-[13px]", res.ok ? "bg-brand-50 text-brand-700" : "bg-leave-bg text-leave")}>
          <p className="font-medium">{res.headline}</p>
          {res.authExpired && <button type="button" onClick={() => openSettings("wint")} className="mt-2 rounded-full bg-leave px-3.5 py-1.5 text-[13px] font-semibold text-on-brand hover:opacity-90">Update auth code</button>}
          {res.fileUrl && <a href={res.fileUrl} download={res.fileName} rel="noopener" className="mt-2 inline-block break-all font-semibold underline">{res.report ? "Download again" : "Download"} {res.fileName}</a>}
          {res.links?.length ? (
            <div className="mt-2 flex flex-col gap-1.5">
              {res.links.map((l) => (
                <a key={l.url} href={downloadHref(l.url)} download={l.fileName} rel="noopener" className="break-all font-semibold underline">
                  Download {linkLabel(l.key)} ({l.fileName})
                </a>
              ))}
            </div>
          ) : null}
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
