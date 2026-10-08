// Route /cases (nav: Escalated): four analytics cards, the searchable list (CasesBoard), Export, the Track case dialog
// and a notification test. Refreshes itself every 15 seconds.
import { AlertTriangle, CheckCircle2, Timer, TrendingUp } from "lucide-react";
import { getStats, listCases } from "@/modules/cases/queries";
import { AutoRefresh } from "@/modules/cases/components/AutoRefresh";
import { CasesBoard } from "@/modules/cases/components/CasesBoard";
import { TrackCaseModal } from "@/modules/cases/components/CaseForms";
import { ExportMenu } from "@/modules/cases/components/ExportMenu";
import { NotifyTest } from "@/modules/cases/components/NotifyTest";

type StatProps = { icon: typeof Timer; label: string; value: string | number; sub?: string | null; warn?: boolean };

/** The two numbers to read first: bold title, big figure. */
function Primary({ icon: Icon, label, value, sub, warn }: StatProps) {
  return (
    <div className={`flex flex-col justify-between rounded-2xl border bg-surface p-5 ${warn ? "border-late bg-late-bg" : "border-line"}`}>
      <p className={`flex items-center gap-2 text-[15px] font-bold ${warn ? "text-late" : "text-ink"}`}><Icon className="size-4" />{label}</p>
      <p className={`display mt-3 text-[76px] leading-[0.9] ${warn ? "text-late" : ""}`}>{value}</p>
      <p className={`mt-2 text-xs ${warn ? "text-late" : "text-ink-3"}`}>{sub ?? "\u00a0"}</p>
    </div>
  );
}

/** Supporting figures: small, stacked. */
function Secondary({ icon: Icon, label, value, sub }: StatProps) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3">
      <p className="flex items-center gap-1.5 text-xs font-medium text-ink-3"><Icon className="size-3.5" />{label}</p>
      <p className="mt-0.5 display text-[28px] leading-none">{value}</p>
      {sub && <p className="mt-1 truncate text-xs text-ink-3" title={sub}>{sub}</p>}
    </div>
  );
}

export default async function CasesPage() {
  const [cases, s] = await Promise.all([listCases(), getStats()]);
  return (
    <>
      <AutoRefresh />
      <header className="flex flex-wrap items-center gap-3 px-5 pb-2 pt-4 md:px-8 md:pt-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Escalated Cases</h1>
          <p className="mt-1 text-[13px] text-ink-2">Escalations tracked from Slack threads. VIP replies alert the TL channel.</p>
        </div>
        <div className="flex items-center gap-2">
          <ExportMenu cases={cases} />
          <TrackCaseModal />
        </div>
      </header>
      <div className="space-y-6 px-5 pt-3 md:px-8">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_minmax(240px,0.7fr)]">
          <Primary icon={TrendingUp} label="Open escalations" value={s.open} sub={`${s.closed} closed`} />
          <Primary icon={AlertTriangle} label="VIP replied, action needed" value={s.needsAction} warn={s.needsAction > 0} sub={s.needsAction > 0 ? "Open the case, then Mark handled" : "Nothing waiting on you"} />
          <div className="grid gap-3">
            <Secondary icon={Timer} label="Average time to resolve" value={s.avgResolve ?? "–"} sub={s.avgResolve ? `over ${s.closed} closed` : "No closed case yet"} />
            <Secondary icon={CheckCircle2} label="Longest to resolve" value={s.longestResolve ?? "–"} sub={s.longestTitle ?? "No closed case yet"} />
          </div>
        </div>
        <CasesBoard cases={cases} />
        <NotifyTest />
      </div>
    </>
  );
}
