"use client";
// The one database check an RCA can ask for: fill in, copy, run in Metabase, paste the result back.
import { Alert } from "@/components/ui/alert";
import { useId, useState } from "react";
import { Check, Copy, Database, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCopy } from "@/core/ui/copy";
import { DB_CONSOLE_URL } from "@/modules/sql/config";
import { fillSql, placeholders, type DataCheck as Check_ } from "../query";

const LABEL: Record<string, string> = { mobile: "Mobile number", email: "Email", pan: "PAN", userid: "User ID" };

export function DataCheck({ check, onResult, disabled }: { check: Check_; onResult?: (text: string) => void; disabled: boolean }) {
  const id = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  const [result, setResult] = useState("");
  const { copied, copy } = useCopy();
  const missing = placeholders(check.sql);
  const sql = fillSql(check.sql, values);
  const ready = !placeholders(sql).length;

  return (
    <section aria-labelledby={`${id}-h`} className="space-y-3 rounded-lg border border-line-strong bg-canvas p-4">
      <div>
        <h3 id={`${id}-h`} className="flex items-center gap-2 text-sm font-semibold"><Database aria-hidden className="size-4 text-brand-700" />Data needed</h3>
        <p className="mt-1 text-sm text-ink-2">{check.why}</p>
      </div>
      {missing.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {missing.map((h) => (
            <label key={h} className="flex min-w-48 flex-1 flex-col gap-1.5 text-xs font-semibold text-ink-2">
              {LABEL[h] ?? h.replaceAll("_", " ")}
              <Input value={values[h] ?? ""} onChange={(e) => setValues({ ...values, [h]: e.target.value })} autoComplete="off" placeholder="Not in the chat: fill in from Finder" className="font-normal" />
            </label>
          ))}
        </div>
      )}
      <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-card p-3 font-mono text-xs leading-5">{sql}</pre>
      {check.unconfirmed.length > 0 && (
        <Alert role="status" variant="warning">Not confirmed: {check.unconfirmed.join(", ")}. If the query fails, paste the error below and it will be corrected.</Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={!ready} onClick={() => void copy(sql)}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy SQL"}</Button>
        <Button variant="outline" size="sm" asChild><a href={DB_CONSOLE_URL} target="_blank" rel="noopener noreferrer">Open Metabase<ExternalLink /></a></Button>
      </div>
      {onResult && (
        <form className="space-y-2 border-t pt-3" onSubmit={(e) => { e.preventDefault(); if (result.trim()) onResult(result.trim()); }}>
          <label htmlFor={`${id}-r`} className="block text-xs font-semibold text-ink-2">Paste the result (or the error)</label>
          <Textarea id={`${id}-r`} value={result} onChange={(e) => setResult(e.target.value)} disabled={disabled} className="max-h-48 font-mono md:text-xs" />
          <Button size="sm" disabled={disabled || !result.trim()}>Update the summary</Button>
        </form>
      )}
    </section>
  );
}
