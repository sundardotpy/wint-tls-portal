// Every module registers here. The sidebar and mobile tab bar are drawn from this list,
// so adding a phase = add a folder under src/modules, a route under src/app/(portal), and a line here.
export type ModuleIcon = "roster" | "clock" | "database" | "code" | "link" | "chat" | "team" | "chart" | "pulse" | "issue";

/** The section a module sits in, the way the left nav groups it (Slack channels, Notion pages). */
export type ModuleGroup = "operations" | "insights" | "tooling";

export type PortalModule = {
  key: string;
  label: string;
  href: string;
  icon: ModuleIcon;
  enabled: boolean;
  /** The section of the left nav it belongs to. */
  group: ModuleGroup;
  /** A small tag on the nav row, for example "New". */
  badge?: string;
  /** Hidden from the phone tab bar: only useful on a laptop (for example it needs a Metabase login). */
  desktopOnly?: boolean;
  /** Always in the nav; the Tabs setting cannot hide it. */
  pinned?: boolean;
};

export const MODULE_GROUPS: { key: ModuleGroup; title: string }[] = [
  { key: "operations", title: "Operations" },
  { key: "insights", title: "Insights" },
  { key: "tooling", title: "Tooling" },
];

export const MODULES: PortalModule[] = [
  { key: "roster", label: "Roster", href: "/roster", icon: "roster", enabled: true, group: "operations", pinned: true },
  { key: "slots", label: "TL Slots", href: "/slots", icon: "clock", enabled: true, group: "operations", pinned: true },
  { key: "issues", label: "Issues", href: "/issues", icon: "issue", enabled: true, group: "operations", badge: "New" },
  { key: "current-cx", label: "Current CX", href: "/people", icon: "team", enabled: true, group: "operations" },
  { key: "one-on-ones", label: "Team 1:1s", href: "/one-on-ones", icon: "chat", enabled: false, group: "operations" },
  { key: "work-distribution", label: "Workload", href: "/work-distribution", icon: "chart", enabled: true, group: "insights" },
  { key: "analytics", label: "Analytics", href: "/analytics", icon: "pulse", enabled: true, group: "insights", badge: "New" },
  { key: "rca", label: "RCA", href: "/rca", icon: "chat", enabled: true, group: "insights", badge: "New", desktopOnly: true },
  { key: "sql-repo", label: "SQL Repo", href: "/sql", icon: "database", enabled: true, group: "tooling", desktopOnly: true },
  { key: "actions", label: "Actions", href: "/actions", icon: "code", enabled: true, group: "tooling", desktopOnly: true },
  { key: "tools", label: "Tools", href: "/tools", icon: "link", enabled: true, group: "tooling" },
];

// Tabs a person has switched off in Settings > Tabs. Kept in a cookie (read by the server so the nav never flashes) and
// cleared on sign out, which brings every tab back. Pinned modules cannot be hidden.
export const HIDDEN_TABS_COOKIE = "wtl_hidden_tabs";
/** "collapsed" or "expanded": the left nav as this browser last had it. A cookie, so the server draws it right the first time. */
export const SIDEBAR_COOKIE = "wtl_sidebar";
export const parseHidden = (raw: string | undefined): string[] => (raw ?? "").split(",").filter((k) => MODULES.some((m) => m.key === k && m.enabled && !m.pinned));
export const navModules = (hidden: string[]) => MODULES.filter((m) => m.enabled && !hidden.includes(m.key));
