"use client";
// The message box: what is typed, the links found in it, and send or stop.
import { useRef } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupText, InputGroupTextarea } from "@/components/ui/input-group";
import { linksIn, LinkButton } from "./RichText";

export function Composer({ value, onChange, onSend, onStop, busy, started }: {
  value: string; onChange: (v: string) => void; onSend: () => void; onStop: () => void; busy: boolean; started: boolean;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const links = linksIn(value);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSend(); box.current?.focus(); }}>
      <label htmlFor="rca-input" className="sr-only">{started ? "Follow-up" : "Slack thread or Robylon link"}</label>
      <InputGroup className="rounded-2xl bg-card shadow-menu dark:bg-card has-[[data-slot=input-group-control]:focus-visible]:border-input has-[[data-slot=input-group-control]:focus-visible]:ring-0">
        {links.length > 0 && (
          <InputGroupAddon align="block-start" className="flex-wrap gap-1 pb-0" aria-label="Links found">
            {links.map((l) => <LinkButton key={l} href={l} />)}
          </InputGroupAddon>
        )}
        <InputGroupTextarea ref={box} id="rca-input" value={value} onChange={(e) => onChange(e.target.value)} autoFocus={!started}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); } }}
          placeholder={started ? "Ask a follow-up, or add what you know" : "Paste a Slack thread or Robylon link. You can add a phone number or what the customer said."}
          className={`px-4 pt-3.5 pb-1 ${started ? "min-h-11 max-h-48" : "min-h-20 max-h-80"}`} />
        <InputGroupAddon align="block-end" className="pt-1 pr-2.5 pb-2.5 pl-4">
          <InputGroupText className="text-xs font-normal">{started ? "Enter to send, Shift + Enter for a new line" : "Takes about a minute. Sources are only read, never changed."}</InputGroupText>
          {busy
            ? <Button key="stop" type="button" size="icon" variant="outline" className="ml-auto" aria-label="Stop" onClick={onStop}><Square className="size-3 fill-current" /></Button>
            : <Button key="send" size="icon" className="ml-auto" aria-label={started ? "Send" : "Analyse"} disabled={!value.trim()}><ArrowUp /></Button>}
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}
