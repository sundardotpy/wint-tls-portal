"use client";
// A titled panel: up from the bottom on a phone, in from the right on a wider screen.
import { memo } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

/** Goes inside a panel. It stops updating once `open` is false, so the last content stays put while the panel slides away. */
export const KeepWhileClosing = memo(function KeepWhileClosing({ children }: { open: boolean; children: React.ReactNode }) { return children; }, (_, next) => !next.open);

export function SidePanel({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent aria-describedby={undefined}>
        <KeepWhileClosing open={open}>
          <SheetTitle className="border-b border-line px-6 py-4 pr-14 text-base font-semibold">{title}</SheetTitle>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 pt-4 pb-6">{children}</div>
        </KeepWhileClosing>
      </SheetContent>
    </Sheet>
  );
}
