// The seven areas of the admin page. Each is a server component built from the same controls as before, laid out in two columns on a wide
// screen so no area needs a long scroll.
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SETTINGS } from "@/core/config-defs";
import { cn } from "@/core/ui/cn";
import { DEFAULTS, PLACEHOLDERS } from "@/modules/slack-daily/templates";
import { checkDatabase, checkDelivery, checkOllama, checkOpenRouter, checkSlackBot, clearTodaysPost, disconnectRobylonFor, fillTrainingFromRoster, giveEveryoneChatAndCalls, postDailyNow, previewDaily, readRobylonNow, resendIfMissing, sendSlackTest } from "./actions";
import { MessageEditor, Runs, SettingField } from "./components/AdminUI";
import type { adminOverview } from "./queries";
import { tabHref, type Tile, type Tone } from "./status";

export type Overview = Awaited<ReturnType<typeof adminOverview>>;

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
function TriesList({ o, empty }: { o: Overview; empty: string }) {
  if (!o.log.length) return <p className="text-[13px] text-ink-3">{empty}</p>;
  return (
    <ul className="text-[13px]">
      {o.log.map((l, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-3 border-t border-line py-1.5 first:border-0">
          <span className="w-16 font-medium">{l.kind === "morning" ? "9 AM" : "6:30 PM"}</span>
          <span className={cn("w-16", l.outcome === "posted" || l.outcome === "resent" ? "font-semibold text-brand-700" : l.outcome === "skipped" ? "text-ink-3" : "font-semibold text-leave")}>{l.outcome}</span>
          <span className="text-ink-2">{l.via}</span>
          <span className="min-w-0 flex-1 truncate text-ink-3" title={l.detail ?? ""}>{l.detail}</span>
          <span className="text-ink-3">{when(l.at)}</span>
        </li>
      ))}
    </ul>
  );
}

export function OverviewPanel({ tiles, o }: { tiles: Tile[]; o: Overview }) {
  return (
    <div className="flex flex-col gap-6">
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
      <Cols even>
        <Card title="Do something now" blurb="Quick checks. Nothing here posts to Slack.">
          <Runs actions={[{ label: "Check delivery", run: checkDelivery }, { label: "Preview 9 AM", run: previewDaily.bind(null, "morning") }, { label: "Preview 6:30 PM", run: previewDaily.bind(null, "evening") }]} />
        </Card>
        <Card title="Recent tries" blurb="The scheduled posts, newest first."><TriesList o={o} empty="Nothing logged yet." /></Card>
      </Cols>
    </div>
  );
}

// ---- Slack ----
export function SlackPanel({ o }: { o: Overview }) {
  return (
    <Cols>
      <Card title="Daily posts" blurb="The bot that posts the 9 AM suggestion and the 6:30 PM queue check. It only needs the chat:write scope, and must be invited to the channel.">
        <div>{["SLACK_DAILY_BOT_TOKEN", "SLACK_DAILY_CHANNEL_ID"].map((k) => field(o, k))}</div>
        <Runs actions={[{ label: "Check the bot", run: checkSlackBot.bind(null, "daily") }, { label: "Send a test message", run: sendSlackTest, confirm: "Post a test message to the daily channel?" }]} />
      </Card>
      <Card title="Escalated cases" blurb="The cases bot. It posts alerts only to the one TL channel below.">
        <div>{["SLACK_BOT_TOKEN", "SLACK_TL_CHANNEL_ID"].map((k) => field(o, k))}</div>
        <Runs actions={[{ label: "Check the bot", run: checkSlackBot.bind(null, "cases") }]} />
      </Card>
    </Cols>
  );
}

// ---- Messages ----
export function MessagesPanel({ saved }: { saved: { morning?: string; evening?: string } }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-3xl text-[13px] leading-5 text-ink-2">Change what the bot says. Fill-ins in {"{braces}"} are replaced when it posts. Preview shows the result without posting; Save changes the next 9 AM or 6:30 PM post; Send to channel posts what is in the box now.</p>
      <Cols>
        <Card title="9 AM: who to consider today"><MessageEditor kind="morning" title="Wording" initial={saved.morning ?? DEFAULTS.morning} defaultText={DEFAULTS.morning} custom={Boolean(saved.morning)} placeholders={PLACEHOLDERS.morning} /></Card>
        <Card title="6:30 PM: queue check"><MessageEditor kind="evening" title="Wording" initial={saved.evening ?? DEFAULTS.evening} defaultText={DEFAULTS.evening} custom={Boolean(saved.evening)} placeholders={PLACEHOLDERS.evening} /></Card>
      </Cols>
    </div>
  );
}

// ---- Schedule ----
export function SchedulePanel({ o, base }: { o: Overview; base: string }) {
  const url = (p: string) => `curl -X POST -H "Authorization: Bearer <cron token>" ${base}${p}`;
  return (
    <Cols>
      <Col>
        <Card title="Scheduler" blurb="Your scheduler calls these addresses with the cron token as a Bearer token. Add ?dry=1 to look without posting.">
          <div>{field(o, "DAILY_CRON_TOKEN")}</div>
          <pre className="whitespace-pre-wrap break-all rounded-[14px] bg-sunken px-4 py-3 text-[12px] leading-6">{`${url("/api/slack/morning")}   # 9:00 AM
${url("/api/slack/evening")}   # 6:30 PM
${url("/api/slack/verify")}    # 9:15 AM and 6:45 PM`}</pre>
        </Card>
        <Card title="Run it now" blurb="Post outside the schedule, for a test or a one-off.">
          <Runs actions={[
            { label: "Preview 9 AM", run: previewDaily.bind(null, "morning") }, { label: "Post 9 AM now", run: postDailyNow.bind(null, "morning"), confirm: "Post the 9 AM message to Slack now?" },
            { label: "Preview 6:30 PM", run: previewDaily.bind(null, "evening") }, { label: "Post 6:30 PM now", run: postDailyNow.bind(null, "evening"), confirm: "Post the 6:30 PM message to Slack now?" },
          ]} />
          <Runs actions={[{ label: "Let 9 AM post again today", run: clearTodaysPost.bind(null, "morning") }, { label: "Let 6:30 PM post again today", run: clearTodaysPost.bind(null, "evening") }]} />
        </Card>
      </Col>
      <Col>
        <Card title="Delivery" blurb="The scheduler's /api/slack/verify call, a few minutes after each post, checks the message went out and sends it again if it is missing: the 9 AM one until 12:00 PM, the 6:30 PM one until 9:30 PM.">
          <Runs actions={[
            { label: "Check delivery now", run: checkDelivery },
            { label: "Resend 9 AM if missing", run: resendIfMissing.bind(null, "morning"), confirm: "If today's 9 AM message is not in the channel, send it now?" },
            { label: "Resend 6:30 PM if missing", run: resendIfMissing.bind(null, "evening"), confirm: "If today's 6:30 PM message is not in the channel, send it now?" },
          ]} />
          <p className="text-[12px] leading-5 text-ink-3">To confirm a message is still in the channel (not deleted), add <code>channels:history</code> (public) or <code>groups:history</code> (private) to the bot and reinstall the app. Without it, &quot;posted&quot; means Slack accepted the message.</p>
        </Card>
        <Card title="Recent tries"><TriesList o={o} empty="Nothing logged yet." /></Card>
      </Col>
    </Cols>
  );
}

// ---- Robylon ----
export function RobylonPanel({ o, name }: { o: Overview; name: string }) {
  return (
    <Cols>
      <Card title="Which sign-in to use" blurb="Robylon has no API key: a person signs in once and the portal keeps that sign-in, encrypted and read-only. The 6:30 PM check and the 9 AM counts use the one named here, or the only one saved.">
        <div>{["ROBYLON_SYNC_USER", "ROBYLON_WORKSPACE_ID"].map((k) => field(o, k))}</div>
      </Card>
      <Card title="Saved sign-ins">
        {o.connections.length ? (
          <ul className="text-[13px]">
            {o.connections.map((c) => (
              <li key={c.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-2 first:border-0">
                <span className="font-semibold">{c.name}</span><span className="text-ink-2">connected {when(c.connectedAt)}</span><span className="text-ink-3">last refreshed {when(c.updatedAt)}</span>
                <span className="ml-auto"><Runs actions={[{ label: "Disconnect", run: disconnectRobylonFor.bind(null, c.name), confirm: `Remove ${c.name}'s Robylon sign-in? They will need to connect again.` }]} /></span>
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-ink-3">Nobody has connected Robylon yet.</p>}
        <div className="flex flex-wrap items-center gap-3">
          <a href="/api/robylon/connect" className="inline-flex min-h-10 items-center rounded-[14px] bg-ink px-4 text-sm font-semibold text-surface hover:opacity-90">Connect Robylon as {name}</a>
          <p className="text-[12px] text-ink-3">Locally, open the portal at 127.0.0.1 first: Robylon refuses localhost.</p>
        </div>
        <Runs actions={[{ label: "Read the queue now", run: readRobylonNow }]} />
        <p className="text-[12px] leading-5 text-ink-3">This uses the saved sign-in for real. Robylon swaps the refresh token each time it is used, so do not run it against a copy of production&apos;s database: it would invalidate production&apos;s sign-in.</p>
      </Card>
    </Cols>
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
      <Card title="OpenRouter" blurb="Names escalated cases.">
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
