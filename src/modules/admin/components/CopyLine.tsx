"use client";
// One line of code with a copy button.
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/core/ui/copy";

export function CopyLine({ text, label }: { text: string; label: string }) {
  const { copied, copy } = useCopy();
  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-sunken py-1 pl-3 pr-1">
      <code className="min-w-0 flex-1 text-[12px] [overflow-wrap:anywhere]">{text}</code>
      <Button type="button" variant="quiet" size="icon-sm" aria-label={copied ? "Copied" : `Copy ${label}`} onClick={() => copy(text)}>{copied ? <Check className="size-4 text-brand-700" /> : <Copy className="size-4" />}</Button>
    </div>
  );
}
