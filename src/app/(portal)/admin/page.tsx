// Route /admin: health, controls, keys, connection checks and data helpers, behind the admin password (on top of the team login).
// One area shows at a time (?tab=), with an overview of what is healthy first.
import { headers } from "next/headers";
import { Alert } from "@/components/ui/alert";
import { requireSession } from "@/core/auth";
import { adminEnabled, adminUser } from "@/core/admin";
import { PageHead } from "@/core/shell/PageHead";
import { Button } from "@/components/ui/button";
import { lock } from "@/modules/admin/actions";
import { AdminNav } from "@/modules/admin/AdminNav";
import { GateForm } from "@/modules/admin/components/AdminUI";
import { ControlsPanel } from "@/modules/admin/components/ControlsPanel";
import { ActivityPanel, ConnectionsPanel, DataPanel, OverviewPanel } from "@/modules/admin/panels";
import { adminOverview, controlViews } from "@/modules/admin/queries";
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
        <header><h1 className="text-lg font-semibold">Admin</h1><p className="mt-1 text-[13px] text-ink-2">Controls, connections and data tools.</p></header>
        {adminEnabled() ? <GateForm /> : <Alert role="status" variant="warning">The admin area is switched off. Set ADMIN_PASSWORD on the server to turn it on.</Alert>}
      </div>
    );
  }

  const query = await searchParams;
  const tab = parseTab(query.tab);
  const o = await adminOverview();
  const tiles = buildStatus({ ...o, viewKey: (process.env.ROSTER_VIEW_KEY ?? "").length >= 16 });
  const people = tab === "people" ? await getPeople() : [];
  const h = await headers(), host = h.get("host") ?? "";
  const origin = `${h.get("x-forwarded-proto")?.split(",")[0] ?? "http"}://${host}`;
  const label = TABS.find((t) => t.key === tab)!.label;

  return (
    <>
      <PageHead title="Admin" sub={<>Unlocked for {name}. Changes apply to everyone from their next page load.</>}>
        <form action={lock}><Button variant="outline">Lock</Button></form>
      </PageHead>

      <div className="grid grid-cols-1 gap-6 px-4 pb-16 pt-5 md:px-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10">
        <AdminNav tab={tab} tiles={tiles} />
        <section aria-label={label} className="min-w-0">
          {tab === "overview" && <OverviewPanel tiles={tiles} o={o} />}
          {tab === "controls" && <ControlsPanel groups={controlViews(o)} />}
          {tab === "people" && <PodsEditor people={people} />}
          {tab === "connections" && <ConnectionsPanel o={o} origin={origin} robylonError={query.robylon_error} />}
          {tab === "activity" && <ActivityPanel o={o} />}
          {tab === "data" && <DataPanel o={o} />}
        </section>
      </div>
    </>
  );
}
