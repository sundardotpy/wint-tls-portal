"use client";
// Connects to Composio, shows the tools the MCP server exposes, fetches connector statuses and runs one tool with JSON arguments.
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import type { Connector } from "@/modules/composio/connectors";
import { fetchComposioConnectors, runComposioTool, testComposio } from "../actions";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { OptionSelect } from "@/core/ui/OptionSelect";

export function ComposioTester() {
  const [tools, setTools] = useState<{ name: string; description: string }[] | null>(null);
  const [tool, setTool] = useState("");
  const [args, setArgs] = useState("{}");
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string; text?: string } | null>(null);
  const [apps, setApps] = useState("Slack, Google Sheets, Robylon");
  const [connectors, setConnectors] = useState<{ ok: boolean; message: string; list?: Connector[] } | null>(null);
  const [pending, start] = useTransition();
  const [fetching, startFetch] = useTransition();

  const connect = () => start(async () => {
    setResult(null);
    const r = await testComposio();
    setTest(r);
    setTools(r.ok ? r.tools : null);
    if (r.ok && r.tools.length) setTool((t) => t || r.tools[0].name);
  });
  const run = () => start(async () => {
    setResult(await runComposioTool(tool, args));
  });
  const fetchConnectors = () => startFetch(async () => {
    const r = await fetchComposioConnectors(apps);
    setConnectors(r.ok ? { ok: true, message: r.message, list: r.connectors } : { ok: false, message: r.message });
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={pending} onClick={connect}>{pending ? "Checking…" : "Test connection"}</Button>
        {test && (
          <p role="status" className={cn("text-[13px] font-medium", test.ok ? "text-brand-700" : "text-leave")}>{test.message}</p>
        )}
      </div>

      {tools && (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-ink-2">Tool ({tools.length})</span>
            <OptionSelect aria-label="Tool" size="sm" value={tool} onChange={setTool} options={tools.map((t) => ({ value: t.name, label: t.name }))} />
            {tools.find((t) => t.name === tool)?.description && <p className="text-[12px] text-ink-3">{tools.find((t) => t.name === tool)!.description}</p>}
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-ink-2">Arguments (JSON)</span>
            <Textarea value={args} onChange={(e) => setArgs(e.target.value)} rows={4} spellCheck={false} className="font-mono md:text-[13px]" />
          </label>
          <div>
            <Button variant="outline" disabled={pending || !tool} onClick={run}>Run tool</Button>
          </div>
        </>
      )}

      {result && (
        <Alert role="status" variant={result.ok ? "success" : "destructive"}><div className="min-w-0 flex-1">
          <p>{result.message}</p>
          {result.text && <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-mono text-[12px] font-normal text-ink">{result.text}</pre>}
        </div></Alert>
      )}

      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <div>
          <p className="text-[14px] font-semibold">Connectors</p>
          <p className="text-[12px] text-ink-2">Searches Composio for these apps and lists each toolkit and whether it is connected.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input value={apps} onChange={(e) => setApps(e.target.value)} aria-label="Connector names" placeholder="Slack, Google Sheets, Robylon" className="min-w-0 flex-1 basis-60" />
          <Button variant="outline" disabled={fetching} onClick={fetchConnectors}>{fetching ? "Fetching…" : "Fetch connectors"}</Button>
        </div>
        {connectors && (
          <div role="status" className="flex flex-col gap-3">
            <p className={cn("text-[13px] font-medium", connectors.ok ? "text-brand-700" : "text-leave")}>{connectors.message}</p>
            {connectors.list && (
              <ul className="flex flex-col gap-2">
                {connectors.list.map((c) => (
                  <li key={c.toolkit} className="rounded-lg border border-line p-3.5 text-[13px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{c.toolkit}</span>
                      <Badge className={cn(c.connected ? "bg-brand-50 text-brand-700" : "bg-extra-bg text-extra")}>
                        {c.connected ? "Connected" : "Not connected"}
                      </Badge>
                    </div>
                    {c.description && <p className="mt-1 text-ink-2">{c.description}</p>}
                    {c.status && <p className="mt-1 text-[12px] text-ink-3">{c.status}</p>}
                    {c.tools.length > 0 && <p className="mt-1.5 font-mono text-[11px] leading-5 text-ink-3">{c.tools.join(", ")}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
