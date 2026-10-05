"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MODULES } from "@/modules/registry";
import { MODULE_ICON } from "./icons";
import { cn } from "../ui/cn";

export function MobileTabBar() {
  const path = usePathname();
  return (
    <nav aria-label="Modules" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[max(env(safe-area-inset-bottom),12px)] pt-2.5 md:hidden">
      {MODULES.filter((m) => m.enabled && !m.desktopOnly).map((m) => {
        const Icon = MODULE_ICON[m.icon];
        const on = path.startsWith(m.href);
        return (
          <Link key={m.key} href={m.href} className="flex min-h-11 flex-1 flex-col items-center justify-center gap-1">
            <span className={cn("flex h-[30px] w-14 items-center justify-center rounded-full transition-colors", on && "bg-brand-50")}>
              <Icon className={cn("size-5", on ? "text-ink" : "text-ink-3")} />
            </span>
            <span className={cn("text-[11px]", on ? "font-semibold text-ink" : "font-medium text-ink-3")}>{m.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
