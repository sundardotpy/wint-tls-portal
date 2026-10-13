"use client";
// Loads the settings dialog only when someone first opens it (event from openSettings), on the section they asked for.

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { OPEN_SETTINGS, type RobylonConn, type Section, type SettingsKey } from "./settings-events";

const SettingsDialog = dynamic(() => import("./SettingsDialog").then((m) => m.SettingsDialog), { ssr: false });
type Ask = { section: Section; addKey: boolean };

/** Loads the settings dialog the first time someone opens it, and opens it on the section they asked for. */
export function LazySettings({ user, keys, robylon }: { user: string; keys: SettingsKey[]; robylon: RobylonConn }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  useEffect(() => {
    if (ask) return;
    const on = (e: Event) => { const d = (e as CustomEvent<Partial<Ask>>).detail; setAsk({ section: d?.section ?? "account", addKey: Boolean(d?.addKey) }); };
    window.addEventListener(OPEN_SETTINGS, on);
    return () => window.removeEventListener(OPEN_SETTINGS, on);
  }, [ask]);
  return ask ? <SettingsDialog user={user} keys={keys} robylon={robylon} initial={ask} /> : null;
}
