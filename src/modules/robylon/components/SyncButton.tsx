"use client";
// "Sync now": runs a sync on YOUR Robylon connection, one slice at a time (each slice is a server call of under a minute),
// until it is done. If a sync is already running (from anyone, or the webhook) it carries that one on instead. Without a
// connection it sends you to Settings > Robylon.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plug, RefreshCw } from "lucide-react";
import { Button } from "@/core/ui/Button";
import { openSettings } from "@/core/shell/settings-events";
import { syncStep } from "../actions";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function SyncButton({ connected, running }: { connected: boolean; running: { user: string; done: number; total: number } | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; user: string } | null>(running);
  const [error, setError] = useState<string | null>(null);
  const driving = useRef(false);

  const drive = useCallback(async () => {
    if (driving.current) return;
    driving.current = true; setBusy(true); setError(null);
    try {
      for (let i = 0; i < 200; i++) { // 200 slices is far more than a full pull needs
        const r = await syncStep();
        if (r.phase === "error") { setError(r.error); if (r.needsConnect) openSettings("robylon"); break; }
        if (r.phase === "done" || r.phase === "idle") break;
        setProgress({ done: r.done, total: r.total, user: r.user });
        await sleep(r.phase === "busy" ? 4000 : 500);
        if (i % 3 === 2) router.refresh(); // show the tickets saved so far
      }
    } catch { setError("Lost contact with the portal. Press Sync now to carry on."); }
    driving.current = false; setBusy(false); setProgress(null); router.refresh();
  }, [router]);

  // A run is going (started elsewhere, or by the webhook): help carry it on while this page is open.
  useEffect(() => { if (running && connected) void drive(); }, [running, connected, drive]);

  if (!connected) {
    return <Button onClick={() => openSettings("robylon")}><Plug className="size-4" />Connect Robylon to sync</Button>;
  }
  return (
    <div className="flex flex-col items-end gap-1.5">
      <Button onClick={() => void drive()} disabled={busy} aria-live="polite">
        <RefreshCw className={busy ? "size-4 animate-spin" : "size-4"} />
        {busy ? `Syncing${progress ? ` · ${progress.done} of ${progress.total} statuses` : "…"}` : "Sync now"}
      </Button>
      {busy && progress && <p className="text-[12px] text-ink-2">Using {progress.user}&apos;s Robylon login. Keep this page open.</p>}
      {error && <p role="alert" className="max-w-sm text-right text-[12px] text-leave">{error}</p>}
    </div>
  );
}
