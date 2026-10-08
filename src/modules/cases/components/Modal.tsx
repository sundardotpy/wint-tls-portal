"use client";
// Small centred dialog used by the case forms.

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

/** A small centred dialog. `trigger` is the button that opens it. */
export function Modal({ trigger, title, description, children, open, onOpenChange }: { trigger: React.ReactNode; title: string; description?: string; children: React.ReactNode; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[min(560px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-canvas p-5 shadow-2xl outline-none md:p-6">
          <div className="mb-4 flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <Dialog.Title className="display text-[28px] leading-none">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1.5 text-[13px] text-ink-2">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label="Close" className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-sunken hover:text-ink"><X className="size-4" /></Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
