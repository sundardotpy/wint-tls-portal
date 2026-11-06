// People vocabulary: teams, levels, departments and the row shape.
export const TEAMS = ["ir", "tl", "quality", "operations", "lnd", "leadership", "manager"] as const;
export type PersonTeam = (typeof TEAMS)[number];

export const TEAM_NAME: Record<PersonTeam, string> = {
  ir: "Associates", tl: "Team leads", quality: "Quality", operations: "Operations", lnd: "L&D", leadership: "Senior team leads", manager: "Managers",
};

export const LEVELS = ["L1", "L2", "L3", "L4", "L5"] as const;

/** Where people go when they leave CX for another team. Free text is allowed too. */
// Where someone can move when they leave CX. QA, L&D and Operations are teams inside this portal, so they are not listed.
export const DEPARTMENTS = ["Analytics", "Business Analyst", "Product ops", "PCG", "Influencer marketing", "PM"] as const;

export type PersonRow = {
  id: number;
  name: string;
  team: PersonTeam;
  level: string | null;
  tlId: number | null;
  tlName: string | null;
  isActive: boolean;
  joinedOn: string | null;
  exitKind: "left_company" | "moved_department" | null;
  exitOn: string | null;
  movedTo: string | null;
  exitNote: string | null;
  aliases: string[];
  avatarUrl: string | null;
  /** Associates reporting to this person (TLs only). */
  reports: number;
  /** Tasks this person is trained on. */
  trained: TrainedTask[];
  /** Primary channel Calls (the calling team) rather than General. Only the calling team can be put on Calls. */
  callingTeam: boolean;
};

/** Tasks an associate can be trained on, and so the columns of Current CX > Tasks Trained. */
export const TRAINED_TASKS = ["chat", "email", "calls", "orm"] as const;
export type TrainedTask = (typeof TRAINED_TASKS)[number];
