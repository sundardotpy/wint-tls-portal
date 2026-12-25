// Phone header, above every page's title bar: logo, name, notifications, settings and theme.
import { Logo } from "../ui/Logo";
import { ThemeToggle } from "./ThemeToggle";
import { NotifyButton } from "./SlotNotifier";
import { SettingsButton } from "./SettingsButton";

export function MobileBrand() {
  return (
    <div className="flex items-center gap-2 bg-frame px-4 py-2.5 md:hidden">
      <Logo className="h-5 shrink-0" />
      <span className="mr-auto text-sm font-semibold tracking-[-0.01em]">CX TL Portal</span>
      <NotifyButton />
      <SettingsButton />
      <ThemeToggle />
    </div>
  );
}
