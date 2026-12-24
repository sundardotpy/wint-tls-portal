// The six areas of the admin page. Each is a server component built from the same controls as before, laid out in two columns on a wide
// screen so no area needs a long scroll.
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SETTINGS } from "@/core/config-defs";
import { cn } from "cn";
import { todayIST } from "@/core/dates";
import { connectedAt } from "@/modules/robylon/connection";
import { checkDatabase, checkOpenCode, checkOpenRouter, fillTrainingFromRoster, giveEveryoneChatAndCalls, testRcaModels, testSlackAlert } from "./actions";
import { ComposioTester } from "./components/ComposioTester";
import { RosterSync } from "@/modules/roster/components/RosterSync";
import { Runs, SettingField } from "./components/AdminUI";
import type { AdminOverview } from "./queries";
import { tabHref, type Tile, type Tone } from "./status";
import { TitledCard } from "@/core/ui/TitledCard";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const Cols = ({ children, even }: { children: React.ReactNode; even?: boolean }) => <div className={cn("grid gap-5 xl:grid-cols-2", even ? "xl:items-stretch" : "xl:items-start")}>{children}</div>;
const Col = ({ children }: { children: React.ReactNode }) => <div className="flex min-w-0 flex-col gap-5">{children}</div>;

const field = (o: AdminOverview, key: string) => {
  const d = SETTINGS.find((s) => s.key === key)!;
  return <SettingField key={key} def={{ key: d.key, label: d.label, secret: d.secret, hint: d.hint }} status={o.settings[key]} />;
};

export const TONE_DOT: Record<Tone, string> = { ok: "bg-brand-600", warn: "bg-extra", off: "bg-ink-3" };
export const TONE_WORD: Record<Tone, string> = { ok: "Working", warn: "Needs attention", off: "Not set up" };

export function Dot({ tone }: { tone: Tone }) {
  return <><span aria-hidden className={cn("size-2 shrink-0 rounded-full", TONE_DOT[tone])} /><span className="sr-only">{TONE_WORD[tone]}: </span></>;
}

// ---- Overview ----
export function OverviewPanel({ tiles }: { tiles: Tile[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {tiles.map((t) => (
        <li key={t.title} className="contents">
          <Card asChild className="group gap-2 p-5 transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-[116px]"><Link href={tabHref(t.tab)}>
            <span className="flex items-center gap-2 text-[14px] font-semibold"><Dot tone={t.tone} />{t.title}<ChevronRight aria-hidden className="ml-auto size-4 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5" /></span>
            <span className="text-[13px] leading-5 text-ink-2">{t.text}</span>
          </Link></Card>
        </li>
      ))}
    </ul>
  );
}

// ---- Composio ----
async function RobylonCard({ error }: { error?: string }) {
  const since = await connectedAt();
  return (
    <TitledCard title="Robylon" hint="The Analytics page reads Robylon directly, with one sign-in for the whole team. Robylon has no API key, so sign in with a Robylon account that can see the Wint Wealth workspace.">
      {error && <Alert variant="destructive">{error}</Alert>}
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
        <span>{since ? `Connected on ${when(since.toISOString())}.` : "Not connected."}</span>
        <a href="/api/robylon/connect" className="font-semibold text-brand-700 underline">{since ? "Reconnect" : "Connect Robylon"}</a>
      </p>
    </TitledCard>
  );
}

export function ComposioPanel({ o, robylonError }: { o: AdminOverview; robylonError?: string }) {
  return (
    <Col>
      <RobylonCard error={robylonError} />
      <TitledCard title="Queue alert" hint="When more than 15 chats are waiting, the scheduled check posts to Slack and names the TL on BOT chat. The check also saves the toggle report.">
        <div>{["SLACK_ALERT_CHANNEL_ID", "SLACK_BOT_TOKEN", "CRON_SECRET"].map((k) => field(o, k))}</div>
        <Runs actions={[{ label: "Send a test message", run: testSlackAlert, confirm: "Post a test message in the alert channel?" }]} />
      </TitledCard>
      <TitledCard title="Connection" hint="The MCP server configured on dashboard.composio.dev. The portal calls its tools with the project API key, so connect Google Sheets and Slack there instead of storing credentials here.">
        <div>{["COMPOSIO_MCP_URL", "COMPOSIO_API_KEY"].map((k) => field(o, k))}</div>
      </TitledCard>
      <TitledCard title="Test" hint="Connects over MCP, lists the tools the server exposes, and lets you run one to check the result.">
        <ComposioTester />
      </TitledCard>
      <TitledCard title="Roster from the sheet" hint="Reads one week of the Roster CX Team tab through Google Sheets on Composio. OpenCode Go (key under AI keys) reads each kind of cell; it gets the tags, colour and team, not names. Sync today writes at once; a week is written only when you press Write.">
        <RosterSync start={todayIST()} />
      </TitledCard>
    </Col>
  );
}

// ---- Wint APIs ----
export function WintPanel({ o }: { o: AdminOverview }) {
  return (
    <Cols>
      <TitledCard title="Shared secret" hint="Account reactivation needs a secret on top of the TL's own auth code. It is kept here, encrypted, and sent by the portal: TLs never see it. Everything else a TL needs (their agent ID and auth code) stays in their own browser.">
        <div>{field(o, "WINT_ADMIN_API_SECRET")}</div>
      </TitledCard>
      <TitledCard title="Action log" hint="Every action run from the Actions tab: who, what, to whom (a user ID, or the last four digits of a mobile), and how it went. It never holds an auth code or a response.">
        {o.actions.length ? (
          <ul className="text-[13px]">
            {o.actions.map((a, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3 border-t border-line py-1.5 first:border-0">
                <span className="w-24 font-medium">{a.who}</span>
                <span className="min-w-0 flex-1 truncate">{a.action} <span className="text-ink-3">{a.target}</span></span>
                <span className={cn("font-semibold", a.ok === null ? "text-ink-3" : a.ok ? "text-brand-700" : "text-leave")}>{a.ok === null ? "not sent" : `${a.ok ? "ok" : "failed"}${a.status ? ` ${a.status}` : ""}`}</span>
                <span className="text-ink-3">{when(a.at)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-ink-3">Nothing run yet.</p>}
      </TitledCard>
    </Cols>
  );
}

// ---- AI keys ----
export function AiPanel({ o }: { o: AdminOverview }) {
  return (
    <Cols>
      <TitledCard title="OpenCode Go & RCA Models" hint="Reads roster cells and runs the two-model RCA harness (fetcher + analyst).">
        <div>{["OPENCODE_API_KEY", "OPENCODE_MODEL", "RCA_FETCH_MODEL", "RCA_ANALYST_MODEL"].map((k) => field(o, k))}</div>
        <Runs actions={[
          { label: "Check the key", run: checkOpenCode },
          { label: "Test RCA models", run: testRcaModels },
        ]} />
      </TitledCard>
      <TitledCard title="OpenRouter" hint="Fallback router when OpenCode Go is not set.">
        <div>{["OPENROUTER_API_KEY", "OPENROUTER_MODEL"].map((k) => field(o, k))}</div>
        <Runs actions={[{ label: "Check the key", run: checkOpenRouter }]} />
      </TitledCard>
    </Cols>
  );
}

// ---- Database ----
export function DatabasePanel({ o }: { o: AdminOverview }) {
  return (
    <Cols>
      <TitledCard title="What is in it" hint={`Connected to ${o.db.name}. Latest migration ${o.db.latest} (${o.db.applied} applied).`}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-0 text-[13px]">
          {Object.entries(o.db.counts).map(([t, n]) => <div key={t} className="flex justify-between gap-2 border-t border-line py-2"><dt className="text-ink-2">{t}</dt><dd className="font-medium">{n ?? "missing"}</dd></div>)}
        </dl>
      </TitledCard>
      <TitledCard title="Helpers" hint="These only add rows or check the connection.">
        <Runs actions={[
          { label: "Check the connection", run: checkDatabase },
          { label: "Fill Tasks Trained from the roster", run: fillTrainingFromRoster, confirm: "Add training rows for anyone who has held a task on the roster? Existing rows are kept." },
          { label: "Give everyone Chat and Calls", run: giveEveryoneChatAndCalls, confirm: "Mark every active associate as trained on Chat and Calls? Existing rows are kept." },
        ]} />
      </TitledCard>
    </Cols>
  );
}
