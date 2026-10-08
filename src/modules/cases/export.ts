// Builds the rows for the cases export and downloads them as CSV (BOM, quoted) or xlsx (loaded only on click).
import { todayIST } from "@/core/dates";
import { fmtWhen } from "./format";
import type { CaseRow } from "./queries";

export const EXPORT_HEAD = ["ID", "Title", "Status", "Priority", "Action needed", "Pending for", "Channels", "Customer mobile", "Customer email", "Messages", "Last activity", "Summary", "Pending items", "Robylon ticket", "Slack threads"];

export const exportRows = (cases: CaseRow[]): (string | number)[][] =>
  cases.map((c) => [
    c.id, c.title, c.status, c.priority, c.needsAction ? "Yes" : "No", c.pendingFor,
    c.threads.map((t) => t.channelName ?? t.channelId).join(", "), c.mobile ?? "", c.email ?? "", c.messages, c.lastAt ? fmtWhen(c.lastAt) : "",
    c.summary ?? "", c.pending.join("; "), c.ticketUrl ?? "",
    c.threads.map((t) => `https://slack.com/app_redirect?channel=${t.channelId}&message_ts=${t.threadTs}`).join("\n"),
  ]);

/** Quoted CSV with a BOM so Excel opens it as UTF-8. */
export const toCsv = (rows: (string | number)[][]): string =>
  "﻿" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");

const fileName = (ext: string) => `escalated-cases-${todayIST()}.${ext}`;

function save(blob: Blob, name: string) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const downloadCsv = (cases: CaseRow[]) => save(new Blob([toCsv([EXPORT_HEAD, ...exportRows(cases)])], { type: "text/csv;charset=utf-8" }), fileName("csv"));

export async function downloadXlsx(cases: CaseRow[]) {
  const { default: writeXlsxFile } = await import("write-excel-file/universal"); // loaded only when someone exports
  const data = [EXPORT_HEAD.map((h) => ({ value: h, fontWeight: "bold" as const })), ...exportRows(cases)];
  const widths = [6, 48, 9, 9, 13, 12, 28, 16, 28, 10, 20, 70, 50, 40, 60];
  save(await writeXlsxFile(data, { columns: widths.map((width) => ({ width })) }).toBlob(), fileName("xlsx"));
}
