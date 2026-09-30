"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULES } from "@/modules/registry";
import { MODULE_ICON } from "./icons";
import { cn } from "../ui/cn";

export function MobileTabBar() {
  const path = usePathname();
  return (
    <nav aria-label="Modules" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[max(env(safe-area-inset-bottom),8px)] pt-2 md:hidden">
      {MODULES.filter((m) => m.enabled).map((m) => {
        const Icon = MODULE_ICON[m.icon];
        const on = path.startsWith(m.href);
        return (
          <Link key={m.key} href={m.href} className="flex min-h-11 flex-1 flex-col items-center justify-center gap-1">
            <Icon className={cn("size-[22px]", on ? "text-brand-600" : "text-ink-3")} />
            <span className={cn("text-[11px]", on ? "font-semibold text-brand-700" : "font-medium text-ink-3")}>{m.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
