"use client";
// Button that opens the settings dialog. The avatar menu does this on desktop; this is the mobile way in.

import { Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openSettings } from "./settings-events";

export function SettingsButton() {
  return <Button type="button" variant="outline" size="icon" onClick={() => openSettings("account")} aria-label="Settings"><Settings className="size-[18px]" strokeWidth={1.6} /></Button>;
}
