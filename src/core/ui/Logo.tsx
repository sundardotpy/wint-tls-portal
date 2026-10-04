import { cn } from "./cn";

/** The "tl" tile: ink square, serif letters. Sized with a class (size-9). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("display inline-flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-ink text-[20px] text-surface", className)}>tl</span>
  );
}
