// Public read-only Tools page under the same /view/<key> link.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ThemeToggle } from "@/core/shell/ThemeToggle";
import { Logo } from "@/core/ui/Logo";
import { Tag } from "@/core/ui/Tag";
import { viewKeyOk } from "@/modules/roster/public";
import { PublicNav } from "@/modules/roster/components/PublicNav";
import { ToolsView } from "@/modules/tools/components/ToolsView";
import { publicCollections } from "@/modules/tools/public";
import { getToolCollections } from "@/modules/tools/queries";

// The team's tools for associates, opened with the same no-login link as the roster. Sensitive tools are left out.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team tools", robots: { index: false, follow: false } };

export default async function PublicToolsPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!viewKeyOk(key, process.env.ROSTER_VIEW_KEY)) notFound();
  const collections = publicCollections(await getToolCollections());
  return (
    <>
      <header className="flex items-center gap-3 px-5 pb-1 pt-5 md:px-8">
        <Logo className="h-6 shrink-0" />
        <div className="mr-auto min-w-0">
          <h1 className="display text-[44px]">Tools</h1>
          <p className="mt-1 truncate text-[13px] text-ink-2">Sheets, dashboards and portals the team uses</p>
        </div>
        <PublicNav base={`/view/${key}`} current="tools" />
        <Tag>View only</Tag>
        <ThemeToggle />
      </header>
      <ToolsView collections={collections} />
    </>
  );
}
