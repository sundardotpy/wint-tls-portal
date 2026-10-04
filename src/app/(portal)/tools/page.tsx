import { ThemeToggle } from "@/core/shell/ThemeToggle";
import { getToolCollections } from "@/modules/tools/queries";
import { ToolsView } from "@/modules/tools/components/ToolsView";

export default async function ToolsPage() {
  const collections = await getToolCollections();
  return (
    <>
      <header className="sticky top-0 z-20 flex items-center gap-3 px-5 pb-2 pt-4 md:px-8 md:pt-5">
        <div className="mr-auto">
          <h1 className="display text-[48px] md:text-[44px]">Tools</h1>
          <p className="mt-1 text-[13px] text-ink-2">Sheets, dashboards and portals the team uses</p>
        </div>
        <span className="md:hidden"><ThemeToggle /></span>
      </header>
      <ToolsView collections={collections} />
    </>
  );
}
