// Route /sql: the SQL repo. Loads the query templates and renders the builder.
import { requireSession } from "@/core/auth";
import { getTemplates } from "@/modules/sql/queries";
import { SqlBuilder } from "@/modules/sql/components/SqlBuilder";

export const dynamic = "force-dynamic";

export default async function SqlPage() {
  await requireSession();
  let data: Awaited<ReturnType<typeof getTemplates>> = { templates: [], problems: [] };
  let error: string | null = null;
  try { data = await getTemplates(); } catch (e) { error = e instanceof Error ? e.message : "Could not load the templates."; }
  return <SqlBuilder templates={data.templates} problems={data.problems} loadError={error} />;
}
