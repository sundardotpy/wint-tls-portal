// Route /admin: settings, connection checks and database helpers, behind the admin password (on top of the team login).
// One area shows at a time (?tab=), with an overview of what is healthy first.
import { headers } from "next/headers";
import { requireSession } from "@/core/auth";
import { adminEnabled, adminUser } from "@/core/admin";
import { getSetting } from "@/core/config";
import { todayIST } from "@/core/dates";
import { Button } from "@/core/ui/Button";
import { lock } from "@/modules/admin/actions";
import { AdminNav } from "@/modules/admin/AdminNav";
import { GateForm } from "@/modules/admin/components/AdminUI";
import { AiPanel, DatabasePanel, MessagesPanel, OverviewPanel, RobylonPanel, SchedulePanel, SlackPanel, WintPanel } from "@/modules/admin/panels";
import { adminOverview } from "@/modules/admin/queries";
import { TABS, buildStatus, parseTab } from "@/modules/admin/status";
import { KEYS } from "@/modules/slack-daily/templates";
import { getPeople } from "@/modules/people/queries";
import { PodsEditor } from "@/modules/people/components/PodsEditor";

export const dynamic = "force-dynamic";

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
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

  const tab = parseTab((await searchParams).tab);
  const o = await adminOverview();
  const tiles = buildStatus(o, todayIST());
  const h = await headers();
  const base = process.env.PORTAL_BASE_URL?.replace(/\/$/, "") || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const saved = tab === "messages" ? await Promise.all([getSetting(KEYS.morning), getSetting(KEYS.evening)]).then(([morning, evening]) => ({ morning, evening })) : {};
  const people = tab === "people" ? await getPeople() : [];
  const label = TABS.find((t) => t.key === tab)!.label;

  return (
    <div className="px-5 pb-16 md:px-8">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-2 pb-6 pt-4 md:pt-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Admin</h1>
          <p className="mt-1 text-[13px] text-ink-2">Unlocked for {name}. A value saved here is used instead of the environment variable of the same name.</p>
        </div>
        <form action={lock}><Button>Lock</Button></form>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10">
        <AdminNav tab={tab} tiles={tiles} />
        <section aria-label={label} className="min-w-0">
          {tab === "overview" && <OverviewPanel tiles={tiles} o={o} />}
          {tab === "slack" && <SlackPanel o={o} />}
          {tab === "messages" && <MessagesPanel saved={saved} />}
          {tab === "schedule" && <SchedulePanel o={o} base={base} />}
          {tab === "robylon" && <RobylonPanel o={o} name={name} />}
          {tab === "people" && <PodsEditor people={people} />}
          {tab === "wint" && <WintPanel o={o} />}
          {tab === "ai" && <AiPanel o={o} />}
          {tab === "database" && <DatabasePanel o={o} />}
        </section>
      </div>
    </div>
  );
}
