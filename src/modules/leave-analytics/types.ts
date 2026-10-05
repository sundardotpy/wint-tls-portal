/** One person-day from the roster, flattened for analysis. Only floor staff (associates and TLs) are loaded. */
export type DayRow = {
  date: string;
  personId: number;
  name: string;
  team: "ir" | "tl";
  level: string | null;
  /** The TL this person reports to; TLs themselves are grouped under "TLs". */
  pod: string;
  status: string;
  /** For a half day: which half the person is available. */
  half?: "full" | "first_half" | "second_half";
  isLate: boolean;
  /** False for people who have left or moved; their past days stay in team totals but not in lists of who to talk to. */
  isActive?: boolean;
};

export type Holiday = { date: string; name: string; kind: "public" | "festival" };

export type RequestRow = {
  personId: number;
  name: string;
  pod: string;
  type: "full_day" | "half_day" | "extra_day" | "extra_half_day";
  fromDate: string;
  toDate: string;
  /** IST date the request was raised. */
  raisedOn: string;
  status: string;
  /** Raised after the leave had started, as flagged when the request was loaded. */
  backdated: boolean;
  inSlack: boolean;
  inSheet: boolean;
};

/** One person's yearly leave balance from the leave sheet's Tracker tab. Net days: negative is leave taken, positive is an extra day worked. */
export type BalanceRow = {
  personId: number;
  name: string;
  pod: string;
  isActive: boolean;
  joinedOn: string | null;
  entitlement: number;
  carryForward: number;
  availablePerSheet: number | null;
  months: { month: number; net: number }[];
  asOf: string;
};

/** A late login or early logoff announced in Slack. */
export type AttendanceEvent = {
  personId: number | null;
  name: string;
  pod: string;
  isActive: boolean;
  date: string;
  kind: "late_login" | "early_logoff";
  shift: string;
  /** Minutes against the shift; null when the message gave no time. */
  minsOff: number | null;
};

/** Everyone on the floor (active or not), for the filters and for scoping rows that carry no level of their own. */
export type PersonOption = { id: number; name: string; pod: string; level: string | null; isActive: boolean; team: string; joinedOn: string | null; exitOn: string | null };
