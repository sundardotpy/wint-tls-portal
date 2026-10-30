// Route /admin: settings, connection checks and database helpers, behind the admin password (on top of the team login).
import { headers } from "next/headers";
import { requireSession } from "@/core/auth";
import { adminEnabled, adminUser } from "@/core/admin";
import { SETTINGS, type SettingGroup } from "@/core/config-defs";
import { Button } from "@/core/ui/Button";
import { checkDelivery, resendIfMissing, disconnectRobylonFor, checkDatabase, checkOllama, checkOpenRouter, checkSlackBot, clearTodaysPost, fillTrainingFromRoster, giveEveryoneChatAndCalls, lock, postDailyNow, previewDaily, readRobylonNow, sendSlackTest } from "@/modules/admin/actions";
import { adminOverview } from "@/modules/admin/queries";
import { GateForm, MessageEditor, Runs, SettingField } from "@/modules/admin/components/AdminUI";
import { getSetting } from "@/core/config";
import { DEFAULTS, KEYS, PLACEHOLDERS } from "@/modules/slack-daily/templates";

export const dynamic = "force-dynamic";

function Section({ title, blurb, children }: { title: string; blurb?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 md:p-6">
      <header><h2 className="text-[16px] font-semibold">{title}</h2>{blurb && <p className="mt-1 text-[13px] leading-5 text-ink-2">{blurb}</p>}</header>
      {children}
    </section>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function AdminPage() {
  await requireSession();
  const name = await adminUser();
  if (!name) {
    return (
      <div className="mx-auto flex max-w-sm flex-col gap-5 px-5 py-16">
        <header><h1 className="display text-[40px]">Admin</h1><p className="mt-1 text-[13px] text-ink-2">Settings, connection checks and database helpers.</p></header>
        {adminEnabled() ? <GateForm /> : <p className="rounded-[14px] bg-extra-bg px-4 py-3 text-sm font-medium text-extra">The admin area is switched off. Set ADMIN_PASSWORD on the server to turn it on.</p>}
      </div>
    );
  }

  const o = await adminOverview();
  const saved = { morning: await getSetting(KEYS.morning), evening: await getSetting(KEYS.evening) };
  const h = await headers();
  const base = process.env.PORTAL_BASE_URL?.replace(/\/$/, "") || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const fields = (group: SettingGroup) => SETTINGS.filter((s) => s.group === group).map((def) => <SettingField key={def.key} def={{ key: def.key, label: def.label, secret: def.secret, hint: def.hint }} status={o.settings[def.key]} />);

  return (
    <div className="flex flex-col gap-5 px-5 pb-12 md:px-8">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-2 pb-1 pt-4 md:pt-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Admin</h1>
          <p className="mt-1 text-[13px] text-ink-2">Unlocked for {name}. A value saved here is used instead of the environment variable of the same name.</p>
        </div>
        <form action={lock}><Button>Lock</Button></form>
      </header>

      <Section title="Slack: daily posts" blurb="The bot that posts the 9 AM suggestion and the 6:30 PM queue check. It only needs the chat:write scope.">
        <div>{fields("Slack: daily posts")}</div>
        <Runs actions={[{ label: "Check the bot", run: checkSlackBot.bind(null, "daily") }, { label: "Send a test message", run: sendSlackTest, confirm: "Post a test message to the daily channel?" }]} />
      </Section>

      <Section title="Slack: escalated cases" blurb="The cases bot. It posts alerts only to the one TL channel below.">
        <div>{fields("Slack: escalated cases")}</div>
        <Runs actions={[{ label: "Check the bot", run: checkSlackBot.bind(null, "cases") }]} />
      </Section>

      <Section title="Scheduler" blurb="Your scheduler calls these two addresses with the cron token as a Bearer token. Add ?dry=1 to look without posting.">
        <div>{fields("Scheduler")}</div>
        <pre className="overflow-x-auto rounded-[14px] bg-sunken px-4 py-3 text-[12px] leading-5">{`curl -X POST -H "Authorization: Bearer <cron token>" ${base}/api/slack/morning    # 9:00 AM
curl -X POST -H "Authorization: Bearer <cron token>" ${base}/api/slack/evening    # 6:30 PM
curl -X POST -H "Authorization: Bearer <cron token>" ${base}/api/slack/verify     # 9:15 AM and 6:45 PM: sends again if missing`}</pre>
        <Runs actions={[
          { label: "Preview 9 AM", run: previewDaily.bind(null, "morning") }, { label: "Post 9 AM now", run: postDailyNow.bind(null, "morning"), confirm: "Post the 9 AM message to Slack now?" },
          { label: "Preview 6:30 PM", run: previewDaily.bind(null, "evening") }, { label: "Post 6:30 PM now", run: postDailyNow.bind(null, "evening"), confirm: "Post the 6:30 PM message to Slack now?" },
        ]} />
        <div>
          <p className="mb-2 text-[12px] font-semibold text-ink-2">Recent scheduled posts (the once-a-day guard)</p>
          {o.posts.length ? <ul className="text-[13px]">{o.posts.map((p) => <li key={p.kind + p.day} className="flex gap-3 border-t border-line py-1.5 first:border-0"><span className="w-20 font-medium">{p.kind === "morning" ? "9 AM" : "6:30 PM"}</span><span className="text-ink-2">{p.day}</span><span className="ml-auto text-ink-3">{when(p.postedAt)}</span></li>)}</ul> : <p className="text-[13px] text-ink-3">Nothing posted yet.</p>}
          <div className="mt-3"><Runs actions={[{ label: "Let 9 AM post again today", run: clearTodaysPost.bind(null, "morning") }, { label: "Let 6:30 PM post again today", run: clearTodaysPost.bind(null, "evening") }]} /></div>
        </div>
      </Section>

      <Section title="Delivery" blurb="Did today's messages go out? The scheduler's /api/slack/verify call (a few minutes after each post) checks and, if a message is missing and still worth sending, sends it again: the 9 AM one until 12:00 PM, the 6:30 PM one until 9:30 PM.">
        <Runs actions={[
          { label: "Check delivery now", run: checkDelivery },
          { label: "Resend 9 AM if missing", run: resendIfMissing.bind(null, "morning"), confirm: "If today's 9 AM message is not in the channel, send it now?" },
          { label: "Resend 6:30 PM if missing", run: resendIfMissing.bind(null, "evening"), confirm: "If today's 6:30 PM message is not in the channel, send it now?" },
        ]} />
        <p className="text-[12px] leading-5 text-ink-3">To confirm a message is still in the channel (not deleted), the bot needs to read it: add <code>channels:history</code> (public channel) or <code>groups:history</code> (private channel) under OAuth &amp; Permissions and reinstall the app. Without it, "posted" means Slack accepted the message.</p>
        <div>
          <p className="mb-2 text-[12px] font-semibold text-ink-2">Recent tries</p>
          {o.log.length ? (
            <ul className="text-[13px]">
              {o.log.map((l, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-x-3 border-t border-line py-1.5 first:border-0">
                  <span className="w-16 font-medium">{l.kind === "morning" ? "9 AM" : "6:30 PM"}</span>
                  <span className={l.outcome === "posted" || l.outcome === "resent" ? "w-16 font-semibold text-brand-700" : l.outcome === "skipped" ? "w-16 text-ink-3" : "w-16 font-semibold text-leave"}>{l.outcome}</span>
                  <span className="text-ink-2">{l.via}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-3" title={l.detail ?? ""}>{l.detail}</span>
                  <span className="text-ink-3">{when(l.at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-ink-3">Nothing logged yet.</p>}
        </div>
      </Section>

      <Section title="Bot messages" blurb="Change what the bot says. Fill-ins in {braces} are replaced when it posts. Preview shows the result without posting; Save changes the next 9 AM / 6:30 PM post.">
        <MessageEditor kind="morning" title="9 AM: who to consider today" initial={saved.morning ?? DEFAULTS.morning} defaultText={DEFAULTS.morning} custom={Boolean(saved.morning)} placeholders={PLACEHOLDERS.morning} />
        <MessageEditor kind="evening" title="6:30 PM: queue check" initial={saved.evening ?? DEFAULTS.evening} defaultText={DEFAULTS.evening} custom={Boolean(saved.evening)} placeholders={PLACEHOLDERS.evening} />
      </Section>

      <Section title="Robylon" blurb="Robylon has no API key: a person signs in once and the portal keeps that sign-in (encrypted, read-only). The 6:30 PM check reads Robylon with the one named below, or the only one saved.">
        <div>{fields("Robylon")}</div>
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
          <a href="/api/robylon/connect" className="inline-flex min-h-10 items-center rounded-[14px] border border-line bg-surface px-4 text-sm font-semibold hover:bg-sunken">Connect Robylon as {name}</a>
          <p className="text-[12px] text-ink-3">Locally, open the portal at 127.0.0.1 first: Robylon refuses localhost.</p>
        </div>
        <Runs actions={[{ label: "Read the queue now", run: readRobylonNow }]} />
        <p className="text-[12px] text-ink-3">This uses the saved sign-in for real. Robylon swaps the refresh token each time it is used, so do not run it against a copy of production&apos;s database: it would invalidate production&apos;s sign-in.</p>
      </Section>

      <Section title="AI keys" blurb="OpenRouter names escalated cases. The shared Ollama key is used for anyone who has not saved their own under Settings > API Keys; their own always wins.">
        <div>{fields("AI")}</div>
        <Runs actions={[{ label: "Check OpenRouter key", run: checkOpenRouter }, { label: "Check shared Ollama key", run: checkOllama }]} />
      </Section>

      <Section title="Database" blurb={`Connected to ${o.db.name}. Latest migration ${o.db.latest} (${o.db.applied} applied). These helpers only add rows or clear a post marker.`}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-[13px] sm:grid-cols-4">
          {Object.entries(o.db.counts).map(([t, n]) => <div key={t} className="flex justify-between gap-2 border-t border-line py-1.5"><dt className="text-ink-2">{t}</dt><dd className="font-medium">{n ?? "missing"}</dd></div>)}
        </dl>
        <Runs actions={[
          { label: "Check the connection", run: checkDatabase },
          { label: "Fill Tasks Trained from the roster", run: fillTrainingFromRoster, confirm: "Add training rows for anyone who has held a task on the roster? Existing rows are kept." },
          { label: "Give everyone Chat and Calls", run: giveEveryoneChatAndCalls, confirm: "Mark every active associate as trained on Chat and Calls? Existing rows are kept." },
        ]} />
      </Section>
    </div>
  );
}
