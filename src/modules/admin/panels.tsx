// The areas of the admin page, apart from TLs & channels (PodsEditor). Each is a server component; the forms and buttons are in components/.
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SETTINGS } from "@/core/config-defs";
import { cn } from "cn";
import { fmtStamp, todayIST } from "@/core/dates";
import { runPeopleCheck, runRosterSync, checkDatabase, checkOpenCode, checkOpenRouter, fillTrainingFromRoster, giveEveryoneChatAndCalls, testRcaModels, testSlackAlert } from "./actions";
import { CopyLine } from "./components/CopyLine";
import { ComposioTester } from "./components/ComposioTester";
import { RosterSync } from "@/modules/roster/components/RosterSync";
import { Runs, SettingField } from "./components/AdminUI";
import { lastChanges, type AdminOverview } from "./queries";
import { CRON, tabHref, type Tile, type Tone } from "./status";
import { TitledCard } from "@/core/ui/TitledCard";

const Cols = ({ children }: { children: React.ReactNode }) => <div className="grid gap-5 xl:grid-cols-2 xl:items-start">{children}</div>;
const Col = ({ children }: { children: React.ReactNode }) => <div className="flex min-w-0 flex-col gap-5">{children}</div>;

function Fields({ o, keys }: { o: AdminOverview; keys: string[] }) {
  return (
    <div>
      {keys.map((key) => {
        const d = SETTINGS.find((s) => s.key === key)!, s = o.settings[key];
        return <SettingField key={key} def={{ key: d.key, label: d.label, secret: d.secret, hint: d.hint }} status={s} at={s.at && fmtStamp(s.at)} />;
      })}
    </div>
  );
}

const TONE_DOT: Record<Tone, string> = { ok: "bg-brand-600", warn: "bg-extra", off: "bg-ink-3" };
const TONE_WORD: Record<Tone, string> = { ok: "Working", warn: "Needs attention", off: "Off" };

export function Dot({ tone }: { tone: Tone }) {
  return <><span aria-hidden className={cn("size-2 shrink-0 rounded-full", TONE_DOT[tone])} /><span className="sr-only">{TONE_WORD[tone]}: </span></>;
}

// ---- Overview ----
export function OverviewPanel({ tiles, o }: { tiles: Tile[]; o: AdminOverview }) {
  const changes = lastChanges(o.settings);
  return (
    <Col>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.title} className="contents">
            <Card asChild className="group gap-2 p-5 transition-colors hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><Link href={tabHref(t.tab)}>
              <span className="flex items-center gap-2 text-[14px] font-semibold"><Dot tone={t.tone} />{t.title}<ChevronRight aria-hidden className="ml-auto size-4 text-ink-3 transition-transform duration-200 group-hover:translate-x-0.5" /></span>
              <span className="text-[13px] leading-5 text-ink-2">{t.text}</span>
            </Link></Card>
          </li>
        ))}
      </ul>
      <TitledCard title="Last changes" hint="What was last saved under Controls and Connections. A control that was reset is no longer listed.">
        {changes.length ? (
          <ul className="text-[13px]">
            {changes.map((c) => (
              <li key={c.key} className="flex flex-wrap gap-x-3 border-t border-line py-2 first:border-0 first:pt-0">
                <span className="mr-auto font-medium">{c.label}</span><span className="text-ink-2">{c.by}</span><span className="text-ink-3">{c.at}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-ink-3">Nothing saved here yet.</p>}
      </TitledCard>
    </Col>
  );
}

// ---- Connections ----
/** Only read when the server starts, so they can be checked here but not changed. */
const SERVER_KEYS = [
  ["ACCESS_KEY", "Team key for signing in"], ["SESSION_SECRET", "Signs the login and encrypts what is saved here"], ["ADMIN_PASSWORD", "Opens this page"],
  ["ROSTER_VIEW_KEY", "The key in the associates' roster link"], ["DATABASE_URL", "The database"],
] as const;

export function ConnectionsPanel({ o, origin, robylonError }: { o: AdminOverview; origin: string; robylonError?: string }) {
  const since = o.health.robylonSince;
  return (
    <Cols>
      <Col>
        <TitledCard title="Robylon" hint="The Analytics page reads Robylon directly, with one sign-in for the whole team. Robylon has no API key, so sign in with a Robylon account that can see the Wint Wealth workspace.">
          {robylonError && <Alert variant="destructive">{robylonError}</Alert>}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
            <span>{since ? `Connected on ${since}.` : "Not connected."}</span>
            <a href="/api/robylon/connect" className="font-semibold text-brand-700 underline">{since ? "Reconnect" : "Connect Robylon"}</a>
          </p>
        </TitledCard>
        <TitledCard title="Slack and the scheduler" hint="Where the queue alert is posted. When it is sent is under Controls > Queue alert.">
          <Fields o={o} keys={["SLACK_ALERT_CHANNEL_ID", "SLACK_BOT_TOKEN", "SLACK_SIGNING_SECRET", "ISSUES_CHANNEL_ID", "ISSUES_HANDLER_IDS", "SLACK_FORWARD_URL", "CRON_SECRET"]} />
          <Runs actions={[{ label: "Send a test message", run: testSlackAlert, confirm: "Post a test message in the alert channel?" }]} />
        </TitledCard>
        <TitledCard title="Scheduled jobs" hint="Addresses for cron-job.org. Make one GET job for each, in the Asia/Kolkata time zone, and add the header under Advanced.">
          <div className="flex flex-col gap-1.5">
            <p className="text-[13px] font-semibold">Header for every job</p>
            <CopyLine text="Authorization: Bearer YOUR_SCHEDULER_SECRET" label="the header" />
            <p className="text-[12px] text-ink-2">{(o.settings.CRON_SECRET?.source ?? "none") === "none" ? "No scheduler secret is set yet, so every call is refused. Save one above first." : "The name is Authorization; the value is Bearer, a space, then the scheduler secret saved above. It is never shown here."}</p>
          </div>
          <ul>
            {CRON.map((c) => {
              const last = o.health.jobs.find((j) => j.job === c.job);
              return (
                <li key={c.path} className="flex flex-col gap-1.5 border-t border-line py-3 last:pb-0">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]"><span className="font-semibold">{c.title}</span><span className="text-[12px] text-ink-2">{c.when}</span></p>
                  <CopyLine text={origin + c.path} label={`the ${c.title.toLowerCase()} address`} />
                  <p className="text-[12px] text-ink-2">{c.what}</p>
                  {c.job && <p className={cn("text-[12px]", last?.error ? "text-leave" : "text-ink-3")}>{!last ? "Has not run yet." : last.error ? `Failed ${last.at}: ${last.error}` : `Last ran ${last.at}.`}</p>}
                </li>
              );
            })}
          </ul>
          <Runs actions={[
            { label: "Run roster sync now", run: runRosterSync, confirm: "Write today and the rest of this week from the sheet? Portal edits are kept." },
            { label: "Run people check now", run: runPeopleCheck, confirm: "Check the sheet now? Every TL sees a toast if it finds something. Nobody is changed." },
          ]} />
        </TitledCard>
        <TitledCard title="Wint admin API" hint="Account reactivation needs a secret on top of the TL's own auth code. The portal sends it; TLs never see it.">
          <Fields o={o} keys={["WINT_ADMIN_API_SECRET"]} />
        </TitledCard>
        <TitledCard title="Server keys" hint="Set on the server and read when it starts, so they cannot be changed here.">
          <ul className="text-[13px]">
            {SERVER_KEYS.map(([key, what]) => (
              <li key={key} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0 first:pt-0 last:pb-0">
                <span className="mr-auto min-w-0"><span className="block font-mono text-[12px]">{key}</span><span className="block text-[12px] text-ink-2">{what}</span></span>
                <Badge className={process.env[key] ? "bg-brand-50 text-brand-700" : "bg-extra-bg text-extra"}>{process.env[key] ? "Set" : "Not set"}</Badge>
              </li>
            ))}
          </ul>
        </TitledCard>
      </Col>
      <Col>
        <TitledCard title="OpenCode Go and the RCA models" hint="Reads roster cells and runs the two RCA models (fetcher and analyst).">
          <Fields o={o} keys={["OPENCODE_API_KEY", "OPENCODE_MODEL", "RCA_FETCH_MODEL", "RCA_ANALYST_MODEL"]} />
          <Runs actions={[{ label: "Check the key", run: checkOpenCode }, { label: "Test RCA models", run: testRcaModels }]} />
        </TitledCard>
        <TitledCard title="OpenRouter" hint="Used when OpenCode Go is not set.">
          <Fields o={o} keys={["OPENROUTER_API_KEY", "OPENROUTER_MODEL"]} />
          <Runs actions={[{ label: "Check the key", run: checkOpenRouter }]} />
        </TitledCard>
        <TitledCard title="Composio" hint="Google Sheets and the RCA sources are connected on dashboard.composio.dev. The portal calls them through this MCP server.">
          <Fields o={o} keys={["COMPOSIO_MCP_URL", "COMPOSIO_API_KEY"]} />
          <ComposioTester />
        </TitledCard>
      </Col>
    </Cols>
  );
}

// ---- Activity ----
export function ActivityPanel({ o }: { o: AdminOverview }) {
  return (
    <TitledCard title="Wint actions" hint="The last 40 actions run from the Actions tab: who, what, to whom (a user ID, or the last four digits of a mobile), and how it went. It never holds an auth code or a response.">
      {o.actions.length ? (
        <ul className="text-[13px]">
          {o.actions.map((a, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-3 border-t border-line py-2 first:border-0">
              <span className="w-24 font-medium">{a.who}</span>
              <span className="min-w-0 flex-1 truncate">{a.action} <span className="text-ink-3">{a.target}</span></span>
              <span className={cn("font-semibold", a.ok === null ? "text-ink-3" : a.ok ? "text-brand-700" : "text-leave")}>{a.ok === null ? "not sent" : `${a.ok ? "ok" : "failed"}${a.status ? ` ${a.status}` : ""}`}</span>
              <span className="text-ink-3">{fmtStamp(a.at)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-[13px] text-ink-3">Nothing run yet.</p>}
    </TitledCard>
  );
}

// ---- Data tools ----
export function DataPanel({ o }: { o: AdminOverview }) {
  return (
    <Cols>
      <TitledCard title="Roster from the sheet" hint="Reads one week of the roster sheet (set under Controls > Roster). OpenCode Go reads each kind of cell; it gets the tags, colour and team, not names. Sync today writes at once; a week is written only when you press Write.">
        <RosterSync start={todayIST()} />
      </TitledCard>
      <Col>
        <TitledCard title="Helpers" hint="These only add rows or check the connection.">
          <Runs actions={[
            { label: "Check the connection", run: checkDatabase },
            { label: "Fill Tasks Trained from the roster", run: fillTrainingFromRoster, confirm: "Add training rows for anyone who has held a task on the roster? Existing rows are kept." },
            { label: "Give everyone Chat and Calls", run: giveEveryoneChatAndCalls, confirm: "Mark every active associate as trained on Chat and Calls? Existing rows are kept." },
          ]} />
        </TitledCard>
        <TitledCard title="Database" hint={`Connected to ${o.db.name}. Latest migration ${o.db.latest} (${o.db.applied} applied).`}>
          <dl className="grid grid-cols-1 gap-x-6 text-[13px] sm:grid-cols-2">
            {Object.entries(o.db.counts).map(([t, n]) => <div key={t} className="flex justify-between gap-2 border-t border-line py-2"><dt className="text-ink-2">{t}</dt><dd className="font-medium">{n ?? "missing"}</dd></div>)}
          </dl>
        </TitledCard>
      </Col>
    </Cols>
  );
}
