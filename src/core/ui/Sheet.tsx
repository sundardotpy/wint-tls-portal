"use client";
// The portal's panel dialog: slides up from the bottom on a phone, in from the right on a wider screen.
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#1b1a17]/40" />
        <Dialog.Content aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-[28px] bg-surface shadow-2xl outline-none md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[460px] md:rounded-none md:rounded-l-[28px]">
          <div className="flex justify-center pt-2.5 md:hidden"><span className="h-1 w-10 rounded-full bg-line-strong" /></div>
          <div className="flex items-center gap-3 px-6 pb-3 pt-4 md:pt-6">
            <Dialog.Title className="display mr-auto text-[30px]">{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="rounded-full p-2 hover:bg-sunken"><X className="size-5" /></Dialog.Close>
          </div>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
