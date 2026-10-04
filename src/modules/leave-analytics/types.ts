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
  isLate: boolean;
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
};
