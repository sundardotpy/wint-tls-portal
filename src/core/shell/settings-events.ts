// Opens the settings dialog from anywhere with openSettings(section). Also the section names.
export type Section = "account" | "prefs" | "tabs" | "wint";
export const OPEN_SETTINGS = "wtl:settings";
export const openSettings = (section: Section = "account") => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: section }));
