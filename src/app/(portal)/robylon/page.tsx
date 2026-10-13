// Route /robylon: live Robylon tickets (chat and email, not closed) by status, owner, channel and age. Metadata only.
// ?channel=chat|email narrows every number on the page.
export const maxDuration = 60; // "Sync now" slices run as server actions from this page
import Link from "next/link";
import { requireSession } from "@/core/auth";
import { cn } from "@/core/ui/cn";
import { Card, Empty, Stat, StatGroup, Bar } from "@/modules/leave-analytics/components/ui";
import { SyncButton } from "@/modules/robylon/components/SyncButton";
import { connectionInfo } from "@/modules/robylon/connection";
import { loadTickets } from "@/modules/robylon/data";
import { summarize, AI_OWNER, UNASSIGNED } from "@/modules/robylon/summary";

const th = "pb-2 text-[11px] font-semibold text-ink-3";
// Who-has-what cells: sticky header, body and footer share these.
const hd = "sticky top-0 z-10 border-b border-line bg-sunken px-3 py-2.5 text-[11px] font-semibold text-ink-2";
const td = "border-b border-line bg-surface px-3 py-1.5";
const ft = "sticky bottom-0 border-t border-line bg-sunken px-3 py-2.5";
const when = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

const TABS = [{ key: "all", label: "All" }, { key: "chat", label: "Chat" }, { key: "email", label: "Email" }] as const;

export default async function RobylonPage({ searchParams }: { searchParams: Promise<{ channel?: string; connected?: string; connect_error?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const channel = sp.channel === "chat" ? "chat" : sp.channel === "email" ? "email" : "all";
  const connected = Boolean(await connectionInfo(session.name));
  let data: Awaited<ReturnType<typeof loadTickets>>;
  try { data = await loadTickets(); } catch (e) {
    return <div className="px-5 pb-10 md:px-8"><h1 className="display pt-5 text-[44px]">Robylon</h1><div className="mt-5"><Empty>{e instanceof Error ? e.message : "Could not reach Robylon."}</Empty></div></div>;
  }
  const s = summarize(channel === "all" ? data.rows : data.rows.filter((t) => t.channel === channel));
  const statuses = s.byStatus.map((x) => x.status);
  const max = Math.max(1, ...s.byStatus.map((x) => x.total));
  // Heat is scaled apart for Unassigned (hundreds) and for people (tens), or the people's cells would all look pale.
  const maxOf = (rows: typeof s.byOwner) => Math.max(1, ...rows.flatMap((o) => Object.values(o.byStatus)));
  const cellMax = { people: maxOf(s.byOwner.filter((o) => o.owner !== UNASSIGNED)), unassigned: maxOf(s.byOwner.filter((o) => o.owner === UNASSIGNED)) };

  return (
    <div className="px-5 pb-10 md:px-8">
      <header className="pb-5 pt-4 md:pt-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="display text-[48px] md:text-[44px]">Robylon</h1>
          <SyncButton connected={connected} running={data.running} />
        </div>
        {sp.connected && <p className="mt-2 rounded-[14px] bg-brand-50 px-4 py-2.5 text-[13px] text-brand-700">Robylon is connected. Press Sync now to pull the tickets with your login.</p>}
        {sp.connect_error && <p role="alert" className="mt-2 rounded-[14px] bg-leave-bg px-4 py-2.5 text-[13px] text-leave">Could not connect Robylon: {sp.connect_error}</p>}
        {data.lastError && <p className="mt-2 rounded-[14px] bg-leave-bg px-4 py-2.5 text-[13px] text-leave">The last refresh from Robylon failed, so these numbers are from the last good pull. {data.lastError}</p>}
        <p className="mt-1 text-[13px] text-ink-2">Chat and email tickets that are not closed, from Robylon · {data.lastGood ? `synced ${when(data.lastGood.at)} IST${data.lastGood.user ? ` with ${data.lastGood.user}'s Robylon login${data.lastGood.via === "webhook" ? " (scheduled)" : ""}` : ""}` : "never synced"}, saved in the portal database · voice not included</p>
      </header>

      {data.rows.length === 0 && <div className="mb-5"><Empty>No tickets saved yet. {connected ? "Press Sync now to pull them with your Robylon login." : "Connect Robylon, then press Sync now."}</Empty></div>}

      <nav aria-label="Channel" className="mb-5 flex gap-2">
        {TABS.map((t) => (
          <Link key={t.key} href={t.key === "all" ? "/robylon" : `/robylon?channel=${t.key}`} aria-current={t.key === channel ? "page" : undefined}
            className={cn("rounded-full px-4 py-2 text-sm transition-all duration-150 active:scale-[0.97]", t.key === channel ? "bg-ink font-semibold text-surface" : "border border-line bg-surface font-medium text-ink-2 hover:bg-sunken")}>{t.label}</Link>
        ))}
      </nav>

      <div className="flex flex-col gap-5">
        <StatGroup>
          <Stat lead value={s.total.total} label={channel === "all" ? "Open tickets" : `Open ${channel} tickets`} />
          {channel !== "email" && <Stat value={s.total.chat} label="Chat (WhatsApp)" />}
          {channel !== "chat" && <Stat value={s.total.email} label="Email" />}
          <Stat value={s.unassigned.total} label={`Unassigned · ${s.unassigned.chat} chat, ${s.unassigned.email} email`} tone={s.unassigned.total ? "leave" : undefined} />
        </StatGroup>

        <Card title="By status" hint="Statuses are Robylon's own. Email uses the custom ones (Answered, dependencies and so on).">
          <table className="w-full text-left text-[13px]">
            <thead><tr><th className={th}>Status</th><th className={cn(th, "text-right")}>Chat</th><th className={cn(th, "text-right")}>Email</th><th className={cn(th, "text-right")}>Total</th><th className="w-1/3 min-w-24" /></tr></thead>
            <tbody>
              {s.byStatus.map((x) => (
                <tr key={x.status} className="border-t border-line">
                  <td className="py-2.5 font-semibold">{x.status.replaceAll("_", " ")}</td>
                  <td className="text-right tabular-nums">{x.chat}</td><td className="text-right tabular-nums">{x.email}</td><td className="text-right font-semibold tabular-nums">{x.total}</td>
                  <td className="pl-4"><Bar pct={(x.total / max) * 100} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card title="Who has what" hint="Each cell is how many tickets that person holds in that status; darker means more (Unassigned is shaded on its own scale). Robylon AI is the bot, Unassigned has no owner yet.">
          <div className="max-h-[70vh] overflow-auto rounded-[14px] border border-line">
            <table className="w-full border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr>
                  <th className={cn(hd, "sticky left-0 z-20 min-w-40 text-left")}>Owner</th>
                  <th className={cn(hd, "text-right")}>Total</th>
                  <th className={cn(hd, "border-l border-line text-right")}>Chat</th><th className={cn(hd, "text-right")}>Email</th>
                  {statuses.map((st, i) => <th key={st} className={cn(hd, "min-w-[4.75rem] whitespace-normal text-center leading-4", i === 0 && "border-l border-line")}>{st.replaceAll("_", " ")}</th>)}
                </tr>
              </thead>
              <tbody>
                {s.byOwner.map((o) => (
                  <tr key={o.owner} className="group">
                    <td className={cn(td, "sticky left-0 z-10 bg-surface font-semibold group-hover:bg-sunken", o.owner === UNASSIGNED && "text-leave", o.owner === AI_OWNER && "text-ink-2")}>{o.owner}</td>
                    <td className={cn(td, "text-right text-[15px] font-semibold tabular-nums group-hover:bg-sunken")}>{o.total}</td>
                    <td className={cn(td, "border-l border-line text-right tabular-nums text-ink-2 group-hover:bg-sunken")}>{o.chat || "–"}</td>
                    <td className={cn(td, "text-right tabular-nums text-ink-2 group-hover:bg-sunken")}>{o.email || "–"}</td>
                    {statuses.map((st, i) => {
                      const n = o.byStatus[st] ?? 0, k = Math.sqrt(n / (o.owner === UNASSIGNED ? cellMax.unassigned : cellMax.people));
                      return (
                        <td key={st} className={cn(td, "p-1 text-center", i === 0 && "border-l border-line")}>
                          <span className={cn("block rounded-lg py-1.5 text-[14px] tabular-nums", n ? "font-semibold" : "text-ink-3/50")}
                            style={n ? { background: `color-mix(in srgb, ${o.owner === UNASSIGNED ? "var(--leave)" : "var(--brand-600)"} ${Math.round(14 + k * 70)}%, var(--bg-surface))`, color: k > 0.6 ? "var(--on-brand)" : undefined } : undefined}>{n || "–"}</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className={cn(ft, "sticky left-0 z-10 font-semibold")}>All owners</td>
                  <td className={cn(ft, "text-right text-[15px] font-semibold tabular-nums")}>{s.total.total}</td>
                  <td className={cn(ft, "border-l border-line text-right tabular-nums text-ink-2")}>{s.total.chat}</td><td className={cn(ft, "text-right tabular-nums text-ink-2")}>{s.total.email}</td>
                  {s.byStatus.map((x, i) => <td key={x.status} className={cn(ft, "text-center font-semibold tabular-nums", i === 0 && "border-l border-line")}>{x.total}</td>)}
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

      </div>
    </div>
  );
}
