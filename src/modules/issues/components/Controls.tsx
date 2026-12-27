"use client";
// The status and type menus on an item, Dismiss, and Send again when the Slack reply failed. Only the two handlers get them.
import { useState, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmButton } from "@/core/ui/ConfirmButton";
import { sendAgain, setStatus, setType, type ActionResult } from "../actions";
import { STATUS_LABEL, TYPE_LABEL, TYPES, type Issue, type IssueStatus } from "../types";
import { StatusIcon, TypeTag } from "./parts";

const NEXT: IssueStatus[] = ["raised", "in_progress", "resolved"];

export function Controls({ issue }: { issue: Pick<Issue, "id" | "status" | "type" | "notifyError"> }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (work: () => Promise<ActionResult>) => start(async () => {
    const r = await work().catch((): ActionResult => ({ ok: false, error: "Could not reach the portal. Try again." }));
    setError(r.ok ? null : r.error);
  });
  return (
    <div className="flex flex-col items-start gap-2" aria-busy={busy}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={busy} aria-label={`Status: ${STATUS_LABEL[issue.status]}. Change it`}><StatusIcon status={issue.status} />{STATUS_LABEL[issue.status]}<ChevronDown /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {NEXT.filter((s) => s !== issue.status).map((s) => (
            <DropdownMenuItem key={s} onSelect={() => run(() => setStatus(issue.id, s))}><StatusIcon status={s} />{STATUS_LABEL[s]}{s === "resolved" && <span className="ml-3 text-xs text-ink-3">replies in Slack</span>}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={busy} aria-label={`Type: ${TYPE_LABEL[issue.type]}. Change it`}><TypeTag type={issue.type} /><ChevronDown /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {TYPES.filter((t) => t !== issue.type).map((t) => <DropdownMenuItem key={t} onSelect={() => run(() => setType(issue.id, t))}><TypeTag type={t} /></DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
      {(issue.status === "raised" || issue.status === "in_progress") && (
        <ConfirmButton variant="quiet" size="sm" disabled={busy} title="Dismiss this item?" detail="It leaves the list and nothing is posted in Slack." action="Dismiss" onConfirm={() => run(() => setStatus(issue.id, "dismissed"))}>Not a request, dismiss</ConfirmButton>
      )}
      {issue.status === "resolved" && issue.notifyError && (
        <Alert variant="destructive" className="flex-col">
          <p>Resolved, but the Slack reply did not go out. {issue.notifyError}</p>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => run(() => sendAgain(issue.id))}>Send again</Button>
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
    </div>
  );
}
