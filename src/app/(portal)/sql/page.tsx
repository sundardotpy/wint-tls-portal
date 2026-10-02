import { requireSession } from "@/core/auth";
import { ThemeToggle } from "@/core/shell/ThemeToggle";
import { getTemplates } from "@/modules/sql/queries";
import { SqlBuilder } from "@/modules/sql/components/SqlBuilder";

export const dynamic = "force-dynamic";

export default async function SqlPage() {
  await requireSession();
  let data: Awaited<ReturnType<typeof getTemplates>> = { templates: [], problems: [] };
  let error: string | null = null;
  try { data = await getTemplates(); } catch (e) { error = e instanceof Error ? e.message : "Could not load the templates."; }
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-surface px-4 py-3.5 md:px-8">
        <div className="mr-auto">
          <h1 className="text-[22px] font-bold md:text-xl">SQL Repo</h1>
          <p className="text-xs text-ink-3">Fill in the details, check who it hits, then copy the query</p>
        </div>
        <ThemeToggle />
      </header>
      <SqlBuilder templates={data.templates} problems={data.problems} loadError={error} />
    </>
  );
}
