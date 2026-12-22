// Route /analytics: the deck's controls from Robylon for Emails & Chats (agents, open too long, to pull, toggle report).
import { Suspense } from "react";
import { requireSession } from "@/core/auth";
import { todayIST } from "@/core/dates";
import { agentLoads, nameKey } from "@/modules/analytics/agents";
import { Agents, EmailAgents, EmailOverdue, EmailPullList, EmailSummary, OverdueChats, PullList, Summary, ToggleReport } from "@/modules/analytics/components/Analytics";
import { Refresh } from "@/modules/analytics/components/Refresh";
import { KeepSnapshot } from "@/modules/analytics/components/Snapshot";
import { Tabs } from "@/modules/analytics/components/Tabs";
import { emailLoads } from "@/modules/analytics/emails";
import { readRobylonLive } from "@/modules/analytics/live";
import { pullList } from "@/modules/analytics/pull";
import { getIrs, getRosterStatuses, savedToggle, saveToggle, toggleDays } from "@/modules/analytics/queries";
import { waitingQueue } from "@/modules/analytics/queue";
import { toggleReport } from "@/modules/analytics/toggle";
import { Empty } from "@/modules/work-distribution/components/ui";

export const dynamic = "force-dynamic";

const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ day?: string; channel?: string }> }) {
  await requireSession();
  const today = todayIST();
  const [live, irs, roster] = await Promise.all([
    readRobylonLive().catch((e: unknown) => (e instanceof Error ? e.message : "Could not read Robylon.")),
    getIrs(),
    getRosterStatuses(today),
  ]);
  const agents = typeof live === "string" ? null : agentLoads(live.rows, irs, today);
  const emails = typeof live === "string" ? null : emailLoads({
    rows: live.rows,
    irs,
    perfRows: live.perf,
    activeEmails: live.activeEmails,
    closedEmailsToday: live.closedEmailsToday,
    today,
    now: live.readAt,
  });
  const todays = typeof live === "string" || !agents || live.day !== today ? [] : toggleReport(agents.loads, live.rows, live.taken, roster.statuses);
  // Every visit keeps the latest numbers; the evening check saves them when nobody is looking.
  if (todays.length) await saveToggle(today, todays);
  const pull = agents ? pullList(agents.loads, roster.statuses) : null;
  // Photos by name, under both the portal's spelling and Robylon's.
  const photos = new Map(irs.flatMap((ir) => (ir.avatarUrl ? [[nameKey(ir.name), ir.avatarUrl] as const] : [])));
  for (const a of agents?.loads ?? []) {
    const photo = photos.get(nameKey(a.name));
    if (photo) photos.set(nameKey(a.robylon), photo);
  }
  const days = await toggleDays();
  const sp = await searchParams;
  const asked = sp.day;
  const day = asked && days?.includes(asked) ? asked : today;
  const saved = day === today ? null : await savedToggle(day);
  const report = (
    <ToggleReport rows={saved?.rows ?? todays} days={days} day={day} today={today}
      photos={photos}
      note={saved?.savedAt ? `Saved at ${clock.format(saved.savedAt)}.` : typeof live === "string" ? "" : `So far today, at ${clock.format(live.readAt)}.`} />
  );
  const initialChannel = sp.channel === "chats" || Boolean(asked) ? "chats" : "emails";

  return (
    // Only a good read of today is worth showing again: not an error, and not a saved day someone picked.
    <KeepSnapshot readAt={typeof live === "string" || day !== today ? null : live.readAt.getTime()}>
      <header className="flex flex-wrap items-end justify-between gap-3 pb-5 pt-4 md:pt-5">
        <h1 className="display text-[48px] md:text-[44px]">Analytics</h1>
        <div className="flex items-center gap-3">
          {typeof live !== "string" && <span className="text-[12px] text-ink-2">Read from Robylon at {clock.format(live.readAt)}</span>}
          <Refresh readAt={typeof live === "string" ? null : live.readAt.getTime()} />
        </div>
      </header>
      {typeof live === "string" || !agents || !emails ? (
        <div className="flex flex-col gap-4">
          <Empty>{String(live)}</Empty>
          {!!days?.length && report}
        </div>
      ) : (
        <Tabs
          label="Channel"
          square={false}
          initialValue={initialChannel}
          tabs={[
            {
              value: "emails",
              label: "Emails",
              content: (
                <div className="flex flex-col gap-4">
                  <EmailSummary summary={emails.summary} />
                  <Tabs tabs={[
                    { value: "agents", label: "Agents", content: <EmailAgents loads={emails.loads} unmatched={emails.unmatched} guessed={emails.guessed} now={live.readAt} roster={roster.statuses} photos={photos} /> },
                    { value: "overdue", label: `Open too long (${emails.overdue.length})`, content: <EmailOverdue items={emails.overdue} photos={photos} /> },
                    { value: "pull", label: `Emails to pull (${emails.toPull.length})`, content: <EmailPullList items={emails.toPull} /> },
                  ]} />
                </div>
              ),
            },
            {
              value: "chats",
              label: "Chats",
              content: (
                <div className="flex flex-col gap-4">
                  <Summary queue={waitingQueue(live.queue)} loads={agents.loads} others={agents.others} pull={pull} />
                  <Tabs tabs={[
                    { value: "agents", label: "Agents", content: <Agents {...agents} today={todays} held={live.held} emailCounts={emails.byRobylonName} now={live.readAt} roster={roster.statuses} photos={photos} /> },
                    { value: "overdue", label: "Open too long", content: <Suspense fallback={<Empty>Checking which chats have gone quiet…</Empty>}><OverdueChats photos={photos} /></Suspense> },
                    { value: "pull", label: "Chats to pull", content: <PullList list={pull} rosterEnds={roster.lastDay} photos={photos} /> },
                    { value: "toggle", label: "Toggle report", content: report },
                  ]} />
                </div>
              ),
            },
          ]}
        />
      )}
    </KeepSnapshot>
  );
}
