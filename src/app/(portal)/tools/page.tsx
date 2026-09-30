import { ThemeToggle } from "@/core/shell/ThemeToggle";
import { getToolCollections } from "@/modules/tools/queries";
import { ToolsView } from "@/modules/tools/components/ToolsView";

export default async function ToolsPage() {
  const collections = await getToolCollections();
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-surface px-4 py-3.5 md:px-8">
        <div className="mr-auto">
          <h1 className="text-[22px] font-bold md:text-xl">Tools</h1>
          <p className="text-xs text-ink-3">Sheets, dashboards and portals the team uses</p>
        </div>
        <ThemeToggle />
      </header>
      <ToolsView collections={collections} />
    </>
  );
}
