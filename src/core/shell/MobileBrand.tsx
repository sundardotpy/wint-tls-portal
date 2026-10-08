"use client";
// Phone header (logo, title, notifications, settings, theme) for the pages that do not draw their own.

import { usePathname } from "next/navigation";
import { Logo } from "../ui/Logo";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { SettingsButton } from "./SettingsButton";

// Roster and TL Slots draw this same bar inside their own header (TopBar), with the date controls under it.
const HAS_OWN = ["/roster", "/slots"];

/** The phone header for every other page: logo, title, notifications, settings, theme. */
export function MobileBrand() {
  const path = usePathname();
  if (HAS_OWN.some((p) => path.startsWith(p))) return null;
  return (
    <div className="flex items-center gap-2.5 px-4 pb-1 pt-4 md:hidden">
      <Logo className="h-6 shrink-0" />
      <span className="display mr-auto text-[22px]">CX TL Portal</span>
      <NotifyButton className="flex size-10 items-center justify-center rounded-[14px] border border-line bg-surface text-ink-2 disabled:opacity-40" />
      <SettingsButton className="flex size-10 items-center justify-center rounded-[14px] border border-line bg-surface text-ink-2" />
      <ThemeToggle />
    </div>
  );
}
