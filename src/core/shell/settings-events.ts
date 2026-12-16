// Opens the settings dialog from anywhere with openSettings(section). Also the section names and the saved-key type.
export type Section = "account" | "prefs" | "tabs" | "wint" | "keys";
export type SettingsKey = { provider: string; last4: string; updatedAt: string };
export const OPEN_SETTINGS = "wtl:settings";
export const openSettings = (section: Section = "account", addKey = false) =>
  window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: { section, addKey } }));
