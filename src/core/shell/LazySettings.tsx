"use client";
// Loads the settings dialog only when someone first opens it (event from openSettings), on the section they asked for.

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { OPEN_SETTINGS, type Section } from "./settings-events";

const SettingsDialog = dynamic(() => import("./SettingsDialog").then((m) => m.SettingsDialog), { ssr: false });

/** Loads the settings dialog the first time someone opens it, and opens it on the section they asked for. */
export function LazySettings(props: { user: string; adminHidden: string[]; lead: number }) {
  const [ask, setAsk] = useState<Section | null>(null);
  useEffect(() => {
    if (ask) return;
    const on = (e: Event) => setAsk((e as CustomEvent<Section>).detail ?? "account");
    window.addEventListener(OPEN_SETTINGS, on);
    void import("./SettingsDialog"); // fetched after the page is up, so the first open does not wait for it
    return () => window.removeEventListener(OPEN_SETTINGS, on);
  }, [ask]);
  return ask ? <SettingsDialog {...props} initial={ask} /> : null;
}
