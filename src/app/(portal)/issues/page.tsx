// Route /issues: requests raised in #cx-analytics. ?type=issue or ?type=task narrows the list.
import { NavSegmented } from "@/core/ui/Segmented";
import { PageHead } from "@/core/shell/PageHead";
import { List } from "@/modules/issues/components/List";
import { listIssues } from "@/modules/issues/queries";
import { TYPES } from "@/modules/issues/types";

export const dynamic = "force-dynamic";

const FILTERS = [{ value: "all", label: "All", href: "/issues" }, { value: "issue", label: "Issues", href: "/issues?type=issue" }, { value: "task", label: "Tasks", href: "/issues?type=task" }];

export default async function IssuesPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const asked = (await searchParams).type;
  const type = TYPES.find((t) => t === asked) ?? null;
  return (
    <>
      <PageHead title="Issues"><NavSegmented label="Show" size="sm" items={FILTERS} value={type ?? "all"} /></PageHead>
      <List issues={await listIssues(type)} />
    </>
  );
}
