"use client";
// Button that opens the settings dialog.

import { Settings } from "lucide-react";
import { openSettings } from "./settings-events";

/** Opens the settings dialog. The avatar menu does this on desktop; this is the mobile way in. */
export function SettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => openSettings("account")} aria-label="Settings" title="Settings" className={className}>
      <Settings className="size-[18px]" strokeWidth={1.6} />
    </button>
  );
}
