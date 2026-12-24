// Route /admin: settings, connection checks and database helpers, behind the admin password (on top of the team login).
// One area shows at a time (?tab=), with an overview of what is healthy first.
import { Alert } from "@/components/ui/alert";
import { requireSession } from "@/core/auth";
import { adminEnabled, adminUser } from "@/core/admin";
import { Button } from "@/components/ui/button";
import { lock } from "@/modules/admin/actions";
import { AdminNav } from "@/modules/admin/AdminNav";
import { GateForm } from "@/modules/admin/components/AdminUI";
import { AiPanel, ComposioPanel, DatabasePanel, OverviewPanel, WintPanel } from "@/modules/admin/panels";
import { adminOverview } from "@/modules/admin/queries";
import { TABS, buildStatus, parseTab } from "@/modules/admin/status";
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
        {adminEnabled() ? <GateForm /> : <Alert role="status" variant="warning">The admin area is switched off. Set ADMIN_PASSWORD on the server to turn it on.</Alert>}
      </div>
    );
  }

  const query = await searchParams;
  const tab = parseTab(query.tab);
  const o = await adminOverview();
  const tiles = buildStatus(o);
  const people = tab === "people" ? await getPeople() : [];
  const label = TABS.find((t) => t.key === tab)!.label;

  return (
    <div className="px-5 pb-16 md:px-8">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-2 pb-6 pt-4 md:pt-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Admin</h1>
          <p className="mt-1 text-[13px] text-ink-2">Unlocked for {name}. A value saved here is used instead of the environment variable of the same name.</p>
        </div>
        <form action={lock}><Button variant="outline">Lock</Button></form>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10">
        <AdminNav tab={tab} tiles={tiles} />
        <section aria-label={label} className="min-w-0">
          {tab === "overview" && <OverviewPanel tiles={tiles} />}
          {tab === "composio" && <ComposioPanel o={o} robylonError={query.robylon_error} />}
          {tab === "people" && <PodsEditor people={people} />}
          {tab === "wint" && <WintPanel o={o} />}
          {tab === "ai" && <AiPanel o={o} />}
          {tab === "database" && <DatabasePanel o={o} />}
        </section>
      </div>
    </div>
  );
}
