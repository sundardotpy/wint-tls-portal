// The status icon and the type chip, shared by the list and the item page.
import { Ban, Circle, CircleCheck, Contrast } from "lucide-react";
import { cn } from "cn";
import { Tag } from "@/core/ui/Tag";
import { TYPE_LABEL, type IssueStatus, type IssueType } from "../types";

const ICON: Record<IssueStatus, [typeof Circle, string]> = {
  raised: [Circle, "text-ink-3"], in_progress: [Contrast, "text-extra"], resolved: [CircleCheck, "text-brand-600"], dismissed: [Ban, "text-ink-3"],
};

/** Decorative: the status is always written next to it or in the heading above it. */
export function StatusIcon({ status, className }: { status: IssueStatus; className?: string }) {
  const [Icon, colour] = ICON[status];
  return <Icon aria-hidden className={cn("size-4 shrink-0", colour, className)} />;
}

export const TypeTag = ({ type }: { type: IssueType }) => <Tag kind={type === "issue" ? "leave" : "shift"}>{TYPE_LABEL[type]}</Tag>;
