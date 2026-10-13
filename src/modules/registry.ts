// Every module registers here. The sidebar and mobile tab bar are drawn from this list,
// so adding a phase = add a folder under src/modules, a route under src/app/(portal), and a line here.
export type ModuleIcon = "roster" | "clock" | "database" | "code" | "link" | "chat" | "team" | "chart";

export type PortalModule = {
  key: string;
  label: string;
  href: string;
  icon: ModuleIcon;
  enabled: boolean;
  /** Hidden from the phone tab bar: only useful on a laptop (for example it needs a Metabase login). */
  desktopOnly?: boolean;
  /** Always in the nav; the Tabs setting cannot hide it. */
  pinned?: boolean;
};

export const MODULES: PortalModule[] = [
  { key: "roster", label: "Roster", href: "/roster", icon: "roster", enabled: true, pinned: true },
  { key: "slots", label: "TL Slots", href: "/slots", icon: "clock", enabled: true, pinned: true },
  { key: "sql-repo", label: "SQL Repo", href: "/sql", icon: "database", enabled: true, desktopOnly: true },
  { key: "api-repo", label: "API Repo", href: "/api-repo", icon: "code", enabled: false },
  { key: "tools", label: "Tools", href: "/tools", icon: "link", enabled: true },
  { key: "robylon", label: "Robylon", href: "/robylon", icon: "chart", enabled: true, pinned: true },
  { key: "cases", label: "Escalated", href: "/cases", icon: "chat", enabled: true },
  { key: "current-cx", label: "Current CX", href: "/people", icon: "team", enabled: true },
  { key: "leave-analytics", label: "Analytics", href: "/leave-analytics", icon: "chart", enabled: true },
  { key: "one-on-ones", label: "Team 1:1s", href: "/one-on-ones", icon: "chat", enabled: false },
];

// Tabs a person has switched off in Settings > Tabs. Kept in a cookie (read by the server so the nav never flashes) and
// cleared on sign out, which brings every tab back. Pinned modules cannot be hidden.
export const HIDDEN_TABS_COOKIE = "wtl_hidden_tabs";
export const parseHidden = (raw: string | undefined): string[] => (raw ?? "").split(",").filter((k) => MODULES.some((m) => m.key === k && m.enabled && !m.pinned));
export const navModules = (hidden: string[]) => MODULES.filter((m) => m.enabled && !hidden.includes(m.key));
