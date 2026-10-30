// Opens the settings dialog from anywhere with openSettings(section). Also the section names and the saved-key and Robylon-connection types.
export type Section = "account" | "prefs" | "tabs" | "vips" | "keys" | "robylon";
export type RobylonConn = { connectedAt: string } | null;
export type SettingsKey = { provider: string; last4: string; updatedAt: string };
export const OPEN_SETTINGS = "wtl:settings";
export const openSettings = (section: Section = "account", addKey = false) =>
  window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: { section, addKey } }));
