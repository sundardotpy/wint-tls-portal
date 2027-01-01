// The list: one quiet row per item, grouped by status.
import Link from "next/link";
import { Avatar } from "@/core/ui/Avatar";
import { Empty, EmptyTitle } from "@/components/ui/empty";
import { fmtStamp } from "@/core/dates";
import { issueKey, STATUS_LABEL, type Issue, type IssueStatus } from "../types";
import { StatusIcon, TypeTag } from "./parts";

const GROUPS: IssueStatus[] = ["raised", "in_progress", "resolved"];

function Row({ i }: { i: Issue }) {
  return (
    <li className="border-b border-line last:border-0">
      <Link href={`/issues/${i.id}`} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-[13px] transition-colors hover:bg-ink/[0.03] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring md:flex-nowrap md:px-6">
        <StatusIcon status={i.status} />
        <span className="w-12 shrink-0 text-ink-3 tabular-nums">{issueKey(i.id)}</span>
        <span className="min-w-0 basis-[calc(100%-6.5rem)] font-medium text-ink md:flex-1 md:basis-0 md:truncate">{i.title}</span>
        <span className="flex w-full items-center gap-3 pl-7 text-xs text-ink-2 md:w-auto md:pl-0">
          <TypeTag type={i.type} />
          <span className="truncate md:w-32">{i.reporter}</span>
          <span className="shrink-0 text-ink-3 md:w-32 md:text-right">{fmtStamp(i.resolvedAt ?? i.raisedAt)}</span>
          <span className="ml-auto flex size-6 shrink-0 md:ml-0" title={i.owner ? `Owner: ${i.owner}` : undefined}>
            {i.owner && <><Avatar name={i.owner} src={i.ownerAvatar} size={24} /><span className="sr-only">Owner: {i.owner}</span></>}
          </span>
        </span>
      </Link>
    </li>
  );
}

export function List({ issues }: { issues: Issue[] }) {
  if (!issues.length) {
    return (
      <div className="p-4 md:p-6">
        <Empty><EmptyTitle>Nothing here yet</EmptyTitle>Tag Sundar, Sivaranjini or the CX bot in #cx-analytics and the request shows up here.</Empty>
      </div>
    );
  }
  return GROUPS.map((status) => {
    const rows = issues.filter((i) => i.status === status);
    return rows.length > 0 && (
      <section key={status} aria-labelledby={`group-${status}`}>
        <h2 id={`group-${status}`} className="flex items-center gap-2 border-b border-line bg-sunken px-4 py-2 text-[13px] font-semibold md:px-6">
          <StatusIcon status={status} />{STATUS_LABEL[status]}<span className="font-normal text-ink-3 tabular-nums">{rows.length}</span>
        </h2>
        <ul>{rows.map((i) => <Row key={i.id} i={i} />)}</ul>
      </section>
    );
  });
}
