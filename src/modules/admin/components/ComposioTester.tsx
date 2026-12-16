"use client";
// Connects to Composio, shows the tools the MCP server exposes, and runs one tool with JSON arguments.
import { useState, useTransition } from "react";
import { Button } from "@/core/ui/Button";
import { cn } from "@/core/ui/cn";
import { runComposioTool, testComposio } from "../actions";

const box = "min-h-11 w-full rounded-[14px] border border-line bg-surface px-3.5 py-2 text-base outline-none focus:border-ink md:text-sm";

export function ComposioTester() {
  const [tools, setTools] = useState<{ name: string; description: string }[] | null>(null);
  const [tool, setTool] = useState("");
  const [args, setArgs] = useState("{}");
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [result, setResult] = useState<{ ok: boolean; message: string; text?: string } | null>(null);
  const [pending, start] = useTransition();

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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" disabled={pending} onClick={connect}>{pending ? "Checking…" : "Test connection"}</Button>
        {test && (
          <p role="status" className={cn("text-[13px] font-medium", test.ok ? "text-brand-700" : "text-leave")}>{test.message}</p>
        )}
      </div>

      {tools && (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-ink-2">Tool ({tools.length})</span>
            <select value={tool} onChange={(e) => setTool(e.target.value)} className={box}>
              {tools.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
            </select>
            {tools.find((t) => t.name === tool)?.description && <p className="text-[12px] text-ink-3">{tools.find((t) => t.name === tool)!.description}</p>}
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-ink-2">Arguments (JSON)</span>
            <textarea value={args} onChange={(e) => setArgs(e.target.value)} rows={4} spellCheck={false} className={cn(box, "font-mono text-[13px]")} />
          </label>
          <div>
            <Button disabled={pending || !tool} onClick={run}>Run tool</Button>
          </div>
        </>
      )}

      {result && (
        <div role="status" className={cn("rounded-[14px] px-3.5 py-2.5 text-[13px]", result.ok ? "bg-brand-50 text-brand-700" : "bg-leave-bg text-leave")}>
          <p className="font-medium">{result.message}</p>
          {result.text && <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-mono text-[12px] text-ink">{result.text}</pre>}
        </div>
      )}
    </div>
  );
}
