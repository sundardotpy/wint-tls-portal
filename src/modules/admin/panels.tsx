// The six areas of the admin page. Each is a server component built from the same controls as before, laid out in two columns on a wide
// screen so no area needs a long scroll.
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SETTINGS } from "@/core/config-defs";
import { cn } from "@/core/ui/cn";
import { todayIST } from "@/core/dates";
import { connectedAt } from "@/modules/robylon/connection";
import { checkDatabase, checkOllama, checkOpenCode, checkOpenRouter, fillTrainingFromRoster, giveEveryoneChatAndCalls, testSlackAlert } from "./actions";
import { ComposioTester } from "./components/ComposioTester";
import { RosterSync } from "./components/RosterSync";
import { Runs, SettingField } from "./components/AdminUI";
import type { AdminOverview } from "./queries";
import { tabHref, type Tile, type Tone } from "./status";

export type Overview = AdminOverview;

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function Card({ title, blurb, children, className }: { title: string; blurb?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col gap-4 rounded-[22px] border border-line bg-surface p-5 md:p-6", className)}>
      <header><h2 className="text-[16px] font-semibold">{title}</h2>{blurb && <p className="mt-1 text-[13px] leading-5 text-ink-2">{blurb}</p>}</header>
      {children}
    </section>
  );
}

const Cols = ({ children, even }: { children: React.ReactNode; even?: boolean }) => <div className={cn("grid gap-5 xl:grid-cols-2", even ? "xl:items-stretch" : "xl:items-start")}>{children}</div>;
const Col = ({ children }: { children: React.ReactNode }) => <div className="flex min-w-0 flex-col gap-5">{children}</div>;

const field = (o: Overview, key: string) => {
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
          <Link href={tabHref(t.tab)} className="group flex flex-col sm:min-h-[116px] gap-2 rounded-[20px] border border-line bg-surface p-5 transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
            <span className="flex items-center gap-2 text-[14px] font-semibold"><Dot tone={t.tone} />{t.title}<ChevronRight aria-hidden className="ml-auto size-4 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5" /></span>
            <span className="text-[13px] leading-5 text-ink-2">{t.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ---- Composio ----
async function RobylonCard({ error }: { error?: string }) {
  const since = await connectedAt();
  return (
    <Card title="Robylon" blurb="The Analytics page reads Robylon directly, with one sign-in for the whole team. Robylon has no API key, so sign in with a Robylon account that can see the Wint Wealth workspace.">
      {error && <p role="alert" className="text-[13px] font-medium text-leave">{error}</p>}
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
        <span>{since ? `Connected on ${when(since.toISOString())}.` : "Not connected."}</span>
        <a href="/api/robylon/connect" className="font-semibold text-brand-700 underline">{since ? "Reconnect" : "Connect Robylon"}</a>
      </p>
    </Card>
  );
}

export function ComposioPanel({ o, robylonError }: { o: Overview; robylonError?: string }) {
  return (
    <Col>
      <RobylonCard error={robylonError} />
      <Card title="Queue alert" blurb="When more than 15 chats are waiting, the scheduled check posts to Slack and names the TL on BOT chat. The check also saves the toggle report.">
        <div>{["SLACK_ALERT_CHANNEL_ID", "SLACK_BOT_TOKEN", "CRON_SECRET"].map((k) => field(o, k))}</div>
        <Runs actions={[{ label: "Send a test message", run: testSlackAlert, confirm: "Post a test message in the alert channel?" }]} />
      </Card>
      <Card title="Connection" blurb="The MCP server configured on dashboard.composio.dev. The portal calls its tools with the project API key, so connect Google Sheets and Slack there instead of storing credentials here.">
        <div>{["COMPOSIO_MCP_URL", "COMPOSIO_API_KEY"].map((k) => field(o, k))}</div>
      </Card>
      <Card title="Test" blurb="Connects over MCP, lists the tools the server exposes, and lets you run one to check the result.">
        <ComposioTester />
      </Card>
      <Card title="Roster from the sheet" blurb="Reads one week of the Roster CX Team tab through Google Sheets on Composio. OpenCode Go (key under AI keys) reads each kind of cell; it gets the tags, colour and team, not names. Nothing is written until you press Write.">
        <RosterSync today={todayIST()} />
      </Card>
    </Col>
  );
}

// ---- Wint APIs ----
export function WintPanel({ o }: { o: Overview }) {
  return (
    <Cols>
      <Card title="Shared secret" blurb="Account reactivation needs a secret on top of the TL's own auth code. It is kept here, encrypted, and sent by the portal: TLs never see it. Everything else a TL needs (their agent ID and auth code) stays in their own browser.">
        <div>{field(o, "WINT_ADMIN_API_SECRET")}</div>
      </Card>
      <Card title="Action log" blurb="Every action run from the Actions tab: who, what, to whom (a user ID, or the last four digits of a mobile), and how it went. It never holds an auth code or a response.">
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
      </Card>
    </Cols>
  );
}

// ---- AI keys ----
export function AiPanel({ o }: { o: Overview }) {
  return (
    <Cols>
      <Card title="OpenCode Go" blurb="Reads roster cells when you sync from the sheet (Composio tab).">
        <div>{["OPENCODE_API_KEY", "OPENCODE_MODEL"].map((k) => field(o, k))}</div>
        <Runs actions={[{ label: "Check the key", run: checkOpenCode }]} />
      </Card>
      <Card title="OpenRouter" blurb="Free-models router for AI write-ups.">
        <div>{["OPENROUTER_API_KEY", "OPENROUTER_MODEL"].map((k) => field(o, k))}</div>
        <Runs actions={[{ label: "Check the key", run: checkOpenRouter }]} />
      </Card>
      <Card title="Ollama" blurb="The shared key is used for anyone who has not saved their own under Settings > API Keys; their own always wins.">
        <div>{["OLLAMA_API_KEY", "OLLAMA_HOST", "OLLAMA_MODEL"].map((k) => field(o, k))}</div>
        <Runs actions={[{ label: "Check the shared key", run: checkOllama }]} />
      </Card>
    </Cols>
  );
}

// ---- Database ----
export function DatabasePanel({ o }: { o: Overview }) {
  return (
    <Cols>
      <Card title="What is in it" blurb={`Connected to ${o.db.name}. Latest migration ${o.db.latest} (${o.db.applied} applied).`}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-0 text-[13px]">
          {Object.entries(o.db.counts).map(([t, n]) => <div key={t} className="flex justify-between gap-2 border-t border-line py-2"><dt className="text-ink-2">{t}</dt><dd className="font-medium">{n ?? "missing"}</dd></div>)}
        </dl>
      </Card>
      <Card title="Helpers" blurb="These only add rows or check the connection.">
        <Runs actions={[
          { label: "Check the connection", run: checkDatabase },
          { label: "Fill Tasks Trained from the roster", run: fillTrainingFromRoster, confirm: "Add training rows for anyone who has held a task on the roster? Existing rows are kept." },
          { label: "Give everyone Chat and Calls", run: giveEveryoneChatAndCalls, confirm: "Mark every active associate as trained on Chat and Calls? Existing rows are kept." },
        ]} />
      </Card>
    </Cols>
  );
}
