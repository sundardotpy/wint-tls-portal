// What an item is, and who works the list. No server-only imports, so the page and the tests can use it.
export const TYPES = ["issue", "task"] as const;
export const STATUSES = ["raised", "in_progress", "resolved", "dismissed"] as const;
export type IssueType = (typeof TYPES)[number];
export type IssueStatus = (typeof STATUSES)[number];

export const TYPE_LABEL: Record<IssueType, string> = { issue: "Issue", task: "Task" };
export const STATUS_LABEL: Record<IssueStatus, string> = { raised: "Raised", in_progress: "In progress", resolved: "Resolved", dismissed: "Dismissed" };

/** The two people who may change an item, as named in `people`. They can sign in even when they are not on the floor. */
export const HANDLERS = ["Sundar", "Sivaranjini"];

export const issueKey = (id: number) => `CX-${id}`;

export type Issue = {
  id: number; type: IssueType; status: IssueStatus; title: string; description: string;
  channelId: string; threadTs: string; reporter: string; owner: string | null; ownerAvatar: string | null;
  notifyError: string | null; raisedAt: Date; startedAt: Date | null; resolvedAt: Date | null;
};
