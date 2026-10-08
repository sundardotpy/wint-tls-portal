// The Wint logo mark.
import Image from "next/image";
import { cn } from "./cn";

/** Wint logo, trimmed to the mark so it fills its box. Set the height with a class (h-7); width follows. */
export function Logo({ className }: { className?: string }) {
  return <Image src="/wint-logo.png" alt="Wint Wealth" width={480} height={303} priority className={cn("w-auto", className)} />;
}
