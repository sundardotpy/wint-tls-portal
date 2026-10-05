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
};

export const MODULES: PortalModule[] = [
  { key: "roster", label: "Roster", href: "/roster", icon: "roster", enabled: true },
  { key: "slots", label: "TL Slots", href: "/slots", icon: "clock", enabled: true },
  { key: "sql-repo", label: "SQL Repo", href: "/sql", icon: "database", enabled: true, desktopOnly: true },
  { key: "api-repo", label: "API Repo", href: "/api-repo", icon: "code", enabled: false },
  { key: "tools", label: "Tools", href: "/tools", icon: "link", enabled: true },
  { key: "current-cx", label: "Current CX", href: "/people", icon: "team", enabled: true },
  { key: "leave-analytics", label: "Analytics", href: "/leave-analytics", icon: "chart", enabled: true },
  { key: "one-on-ones", label: "Team 1:1s", href: "/one-on-ones", icon: "chat", enabled: false },
];
