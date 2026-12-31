// Phone header, above every page's title bar: logo, name, notifications, settings and theme.
import { Logo } from "../ui/Logo";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { NewYearLogo } from "@/modules/new-year/NewYearLogo";
import { SettingsButton } from "./SettingsButton";

export function MobileBrand({ newYear }: { newYear?: boolean }) {
  return (
    <div className="flex items-center gap-2 bg-frame px-4 py-2.5 md:hidden">
      <span className="relative shrink-0">
        <Logo className="h-5" />
        {newYear && <NewYearLogo className="-inset-1" />}
      </span>
      <span className="mr-auto text-sm font-semibold tracking-[-0.01em]">CX TL Portal</span>
      <NotifyButton />
      <SettingsButton />
      <ThemeToggle />
    </div>
  );
}
