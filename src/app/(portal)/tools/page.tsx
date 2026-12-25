// Route /tools: links to the sheets, dashboards and portals the team uses, in collections.
import { getToolCollections } from "@/modules/tools/queries";
import { PageHead } from "@/core/shell/PageHead";
import { ToolsView } from "@/modules/tools/components/ToolsView";

export default async function ToolsPage() {
  const collections = await getToolCollections();
  return (
    <>
      <PageHead title="Tools" />
      <ToolsView collections={collections} editable />
    </>
  );
}
