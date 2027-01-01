"use client";
// A button that asks first, in the portal's own dialog.
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export function ConfirmButton({ title, detail, action, onConfirm, danger, ...button }:
  Omit<React.ComponentProps<typeof Button>, "title" | "onClick"> & { title: string; detail?: string; action: string; onConfirm: () => void; danger?: boolean }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild><Button type="button" {...button} /></AlertDialogTrigger>
      <AlertDialogContent aria-describedby={detail ? undefined : ""}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {detail && <AlertDialogDescription>{detail}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant={danger ? "destructive" : "default"} onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
