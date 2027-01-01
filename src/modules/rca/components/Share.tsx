"use client";
// The Share button: makes a public read-only link to the chat as it is now, and turns it off.
import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCopy } from "@/core/ui/copy";

export function Share({ sessionId, busy }: { sessionId: number; busy: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const { copied, copy } = useCopy();
  const url = token ? `${window.location.origin}/share/rca/${token}` : "";

  const call = async (method: "GET" | "POST" | "DELETE") => {
    setWorking(true);
    setError("");
    const r = await fetch(`/api/rca/sessions/${sessionId}/share`, { method }).catch(() => null);
    if (r?.ok) setToken(((await r.json()) as { token: string | null }).token);
    else setError("That did not work. Try again.");
    setWorking(false);
  };

  return (
    <Popover onOpenChange={(open) => { if (open) void call("GET"); }}>
      <PopoverTrigger asChild><Button variant="outline" size="sm"><Share2 />Share</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-24px)] space-y-3 text-sm">
        <p className="font-semibold">{token ? "Public link is on" : "Share a public link"}</p>
        <p className="text-[13px] text-ink-2">Anyone with the link can read this chat as it is now, without signing in. Contacts and source links are left out. Read it for names before you send it.</p>
        {token ? (
          <>
            <Input readOnly value={url} aria-label="Public link" onFocus={(e) => e.target.select()} />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void copy(url)}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy link"}</Button>
              <Button size="sm" variant="outline" asChild><a href={url} target="_blank" rel="noreferrer">Preview</a></Button>
              <Button size="sm" variant="outline" disabled={working || busy} onClick={() => void call("POST")}>Update</Button>
              <Button size="sm" variant="quiet" disabled={working} onClick={() => void call("DELETE")}>Stop sharing</Button>
            </div>
          </>
        ) : (
          <Button size="sm" disabled={working || busy} onClick={() => void call("POST")}>Create link</Button>
        )}
        {error && <p role="alert" className="text-leave">{error}</p>}
      </PopoverContent>
    </Popover>
  );
}
