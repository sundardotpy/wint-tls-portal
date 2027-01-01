"use client";
// The Actions page: the agent ID and auth code form until one is saved (then it lives in Settings), a switch between the groups, and one card per action.

import { Alert } from "@/components/ui/alert";
import { PageHead } from "@/core/shell/PageHead";
import { Card } from "@/components/ui/card";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { NavSegmented } from "@/core/ui/Segmented";
import { openSettings } from "@/core/shell/settings-events";
import { ACTIONS, GROUPS, labelInText, validateFields, type ActionDef, type Group } from "../registry";
import { documentLinks, fileNameFromUrl, linkLabel, type DownloadLink } from "../download";
import { CredsForm, useCreds, type Creds } from "../creds";
import { Input } from "@/components/ui/input";

/** Shown only until an agent ID and auth code are saved; after that they are changed in Settings > Wint auth code. */
function CredentialsCard(c: ReturnType<typeof useCreds>) {
  if (!c.ready) return <Card className="h-[76px]" aria-hidden />;
  if (c.creds) return null;
  return (
    <Card asChild className="gap-3 p-5"><section aria-label="Your Wint credentials">
      <h2 className="text-[16px] font-semibold">Add your agent ID and auth code</h2>
      <CredsForm {...c} />
    </section></Card>
  );
}


type Result = { ok: boolean; headline: string; /** Wint refused the auth code: offer to update it. */ authExpired?: boolean; text?: string; fileUrl?: string; fileName?: string; /** A report link Wint gave us: download it now and copy it. */ report?: boolean; links?: DownloadLink[] };

/** Reports come back as {reportUrl}, a signed download link. Only follow an https link on Amazon's storage. */
function reportLink(j: unknown): URL | null {
  const u = (j as { reportUrl?: unknown } | null)?.reportUrl;
  if (typeof u !== "string") return null;
  try { const url = new URL(u); return url.protocol === "https:" && /\.amazonaws\.com$/.test(url.hostname) ? url : null; } catch { return null; }
}

const WHY: Record<number, string> = { 401: "Your auth code has expired or was not accepted.", 403: "Wint did not allow this for your agent ID or auth code.", 404: "Wint could not find that. Check the ID.", 400: "Wint refused the request.", 422: "Wint refused the request." };

/** The signed links open identity documents, so the answer itself is never shown. */
function documentsResult(raw: string): Result {
  let found: ReturnType<typeof documentLinks>;
  try { found = documentLinks(JSON.parse(raw)); } catch { return { ok: false, headline: "Wint's answer could not be read. Try again." }; }
  const { links, unknown } = found;
  if (unknown) return { ok: links.length > 0, headline: `${unknown === 1 ? "1 document is" : `${unknown} documents are`} stored somewhere this page cannot download from. Tell an admin.`, links };
  return links.length ? { ok: true, headline: `${links.length === 1 ? "1 document" : `${links.length} documents`} found.`, links } : { ok: true, headline: "No KYC documents found for this user." };
}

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
    let text = raw, said = "";
    if (ok && def.documents) return documentsResult(raw);
    try {
      const j = JSON.parse(raw), link = ok ? reportLink(j) : null;
      if (link) return { ok, headline: "Report downloading.", fileUrl: link.href, fileName: fileNameFromUrl(link, "report"), report: true };
      text = JSON.stringify(j, null, 2); if (!ok && typeof j?.message === "string") said = ` "${j.message}"`; } catch { /* not JSON: show as it came */ }
    return { ok, status, headline: ok ? `Done (${status})` : `Wint said ${status}.${said} ${WHY[status] ?? ""}`.trim(), text: text.slice(0, 20_000) || undefined };
  }
  const headline = ok ? `Done (${status})` : `Wint said ${status}. ${WHY[status] ?? ""}`.trim();
  const blob = await res.blob();
  const ext = type.includes("pdf") ? "pdf" : type.includes("sheet") || type.includes("excel") ? "xlsx" : type.includes("csv") ? "csv" : "bin";
  const name = /filename="?([^";]+)"?/i.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `${def.key}-${values[def.target]}.${ext}`;
  return { ok, status, headline: ok ? `Done (${status}). The file is ready.` : headline, fileUrl: URL.createObjectURL(blob), fileName: name };
}

/** One KYC document. Fetched with a POST so the signed link never lands in an address, and so a failure can be shown here. */
function DocumentLink({ link, userId }: { link: DownloadLink; userId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const download = async () => {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/wint/download", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, url: link.url }) });
      if (!res.ok) setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `The portal said ${res.status}.`);
      else {
        const a = document.createElement("a"), href = URL.createObjectURL(await res.blob());
        a.href = href; a.download = link.fileName; a.click();
        setTimeout(() => URL.revokeObjectURL(href), 60_000);
      }
    } catch { setError("The download did not finish. Check your connection and try again."); }
    setBusy(false);
  };
  return (
    <div>
      <button type="button" onClick={download} aria-disabled={busy} className="break-all text-left font-semibold underline">
        {busy ? "Downloading" : "Download"} {linkLabel(link.key)} ({link.fileName})
      </button>
      {error && <p role="alert" className="text-leave">{error}</p>}
    </div>
  );
}

function ActionCard({ def, paused, creds, onCopied }: { def: ActionDef; paused: boolean; creds: Creds | null; onCopied: (ok: boolean) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const change = Boolean(def.changes);
  const valid = validateFields(def, vals);
  const ready = Boolean(creds) && valid.ok && !paused;
  const set = (k: string, v: string) => { setVals({ ...vals, [k]: v }); setRes(null); };

  return (
    <Card asChild className="p-5"><section>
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
              <Input value={vals[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} placeholder={f.placeholder} autoComplete="off" spellCheck={false}
                inputMode={f.kind === "text" || f.kind === "email" ? undefined : "numeric"} />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={change ? "destructive" : "default"} disabled={!ready || busy}>{busy ? "Running…" : change ? `Run ${labelInText(def.label)}` : `Get ${labelInText(def.label)}`}</Button>
          {paused ? <span className="text-[12px] text-ink-3">Paused by an admin.</span> : !creds && <span className="text-[12px] text-ink-3">Add your auth code first.</span>}
        </div>
      </form>
      {res && (
        <Alert role="status" variant={res.ok ? "success" : "destructive"}><div className="min-w-0 flex-1">
          <p>{res.headline}</p>
          {res.authExpired && <Button type="button" size="sm" variant="destructive" className="mt-2" onClick={() => openSettings("wint")}>Update auth code</Button>}
          {res.fileUrl && <a href={res.fileUrl} download={res.fileName} rel="noopener" className="mt-2 inline-block break-all font-semibold underline">{res.report ? "Download again" : "Download"} {res.fileName}</a>}
          {res.links?.length ? (
            <div className="mt-2 flex flex-col gap-1.5">
              {res.links.map((l) => <DocumentLink key={l.url} link={l} userId={vals.userId} />)}
            </div>
          ) : null}
          {res.text && <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-md bg-surface p-3 font-mono text-[12px] font-normal leading-5 text-ink">{res.text}</pre>}
        </div></Alert>
      )}
    </section></Card>
  );
}

export function ActionsApp({ user, group, paused }: { user: string; paused: string[]; group: Group }) {
  const creds = useCreds(user);
  const [toast, setToast] = useState<{ ok: boolean; n: number } | null>(null);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3000); return () => clearTimeout(t); }, [toast]);
  return (
    <>
      <PageHead title="Actions" />
      <div className="flex flex-col gap-5 px-4 pb-16 pt-5 md:px-6">
      <CredentialsCard {...creds} />
      <NavSegmented label="Action groups" value={group} items={GROUPS.map((g) => ({ value: g.key, label: g.label, href: `/actions?group=${g.key}` }))} />
      <div className="motion-stagger grid items-start gap-5 xl:grid-cols-2">
        {ACTIONS.filter((a) => a.group === group).map((a) => <ActionCard key={a.key} def={a} paused={paused.includes(a.key)} creds={creds.creds} onCopied={(ok) => setToast((t) => ({ ok, n: (t?.n ?? 0) + 1 }))} />)}
      </div>
      {/* Silent: no sound, no system notification. Above the phone tab bar. */}
      {toast && (
        <div key={toast.n} role="status" className="pointer-events-none fixed bottom-24 right-4 z-50 animate-in fade-in-0 slide-in-from-bottom-2 rounded-lg border border-line bg-surface px-4 py-3 text-[13px] font-medium shadow-menu md:bottom-6 md:right-6">
          {toast.ok ? "Success" : "Failure"} response copied to clipboard
        </div>
      )}
      </div>
    </>
  );
}
