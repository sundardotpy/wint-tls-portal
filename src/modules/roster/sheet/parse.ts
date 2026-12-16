// Turns one cell of the "Roster CX Team" sheet into a roster entry. Pure functions, no I/O, so the
// rules are unit tested.

export type Team = "ir" | "tl" | "quality" | "operations" | "lnd" | "leadership" | "manager";
export type Status = "working" | "leave" | "half_day" | "sabbatical" | "maternity" | "extra_day" | "week_off";
export type Half = "full" | "first_half" | "second_half";
export type Channel = "chat" | "email" | "calls" | "orm" | "sip" | "repayment" | "mld";
/** Google Sheets colour: components are 0 to 1 and a zero component is left out. */
export type Fill = { red?: number; green?: number; blue?: number } | undefined;

export type ParsedCell = {
  shift: "standard" | "12_to_9";
  status: Status;
  availability: Half;
  isLate: boolean;
  channels: Channel[];
  note: string | null;
};

export const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

const near = (a: number | undefined, b: number, tol = 0.03) => Math.abs((a ?? 0) - b) <= tol;

/** Cell fill to day status. White, light green and anything else unknown count as a normal working day. */
export function statusFromFill(f: Fill): Status {
  if (!f) return "working";
  const { red: r, green: g, blue: b } = f;
  if (near(r, 1) && near(g, 0) && near(b, 0)) return "leave";          // red
  if (near(r, 0) && near(g, 1) && near(b, 0)) return "half_day";       // bright green
  if (near(r, 1) && near(g, 1) && near(b, 0)) return "extra_day";      // yellow
  // pink is no longer sabbatical: it counts as a normal working day for now (sabbaticals are ignored)
  if (near(r, 1) && near(g, 0.6, 0.05) && near(b, 0)) return "maternity"; // orange
  return "working";
}

const CH_TL: Record<string, Channel> = { bot: "chat", email: "email", emails: "email", calls: "calls", orm: "orm", mld: "mld" };

/** The half being worked. "avl in 1st" or "working @ 1st" wins over a half mentioned elsewhere, as in a swap note. */
function halfWorked(low: string): Half {
  const word = (low.match(/(?:avl|working)\W+(?:in\s+)?(?:the\s+)?(1st|first|2nd|second)\b/) ?? low.match(/\b(1st|first|2nd|second)\b/))?.[1];
  return !word ? "full" : word === "1st" || word === "first" ? "first_half" : "second_half";
}

/** The cell without the person's name: the tags that say what they do ("- C - L", "(12-9)"). */
export function tagsOf(text: string, spelling: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  return (norm(t).startsWith(norm(spelling)) ? t.slice(spelling.replace(/\s+/g, " ").trim().length) : t).trim();
}

/**
 * @param text     the cell text; empty or missing means a week off
 * @param spelling how the sheet spells this person's name, so it can be stripped before reading tags
 */
export function parseCell(text: string | null | undefined, fill: Fill, team: Team, spelling: string): ParsedCell {
  if (!text || !text.trim()) {
    return { shift: "standard", status: "week_off", availability: "full", isLate: false, channels: [], note: null };
  }
  const t = text.trim().replace(/\s+/g, " ");
  const low = t.toLowerCase();
  const shift = /12\s*-\s*9/.test(t) ? "12_to_9" : "standard";
  let availability = halfWorked(low);
  const extraHalf = /extra half/.test(low);
  let status = extraHalf ? "extra_day" : statusFromFill(fill);
  if (availability !== "full" && (status === "leave" || status === "working")) status = "half_day";
  if (status !== "half_day" && status !== "extra_day") availability = "full"; // the database only allows a half on these

  const rest = tagsOf(t, spelling);
  const toks = rest.replace(/\(12-9\)|\bL\d\b|avl in (1st|2nd|first|second) half/gi, " ").match(/[A-Za-z]+/g) ?? [];
  const isLate = toks.some((x) => x === "L" || x === "EL");

  const channels = new Set<Channel>();
  if (team === "tl") {
    // "Harsh (Calls, ORM)" and the November style "Puja - ORM" / "Bhavika - Email": the channel words after the name.
    for (const x of toks) {
      const c = CH_TL[x.toLowerCase()];
      if (c) channels.add(c);
    }
  } else if (team === "ir") {
    for (const x of toks) {
      const u = x.toUpperCase();
      if (u === "E" || u === "EL") channels.add("email");
      else if (u === "C") channels.add("calls");
      else if (u === "SIP") channels.add("sip");
      else if (u === "ORM") channels.add("orm");
      else if (u.startsWith("REPAY")) channels.add("repayment");
      else if (u === "BOT") channels.add("chat");
      else if (u === "MLD") channels.add("mld");
    }
    if (channels.size === 0 && ["working", "extra_day", "half_day"].includes(status)) channels.add("chat"); // untagged IRs sit on chat
  }
  const off = ["leave", "sabbatical", "maternity", "week_off"].includes(status);
  return {
    shift, status, availability, isLate,
    channels: off ? [] : [...channels].sort(),
    note: [low.includes("swap") && "Swap", extraHalf && availability === "full" && "Extra half"].filter(Boolean).join(", ") || null,
  };
}

export type PersonRef = { id: number; name: string; team: Team; aliases: string[] };

/** Names on sheet rows that are not part of the CX roster (left, or not CX); skipped without a warning. */
export const IGNORED = ["anusha", "dhruv", "druv", "dipthi"];

/**
 * Finds the person a cell belongs to: the longest known spelling (name or alias) the cell starts with,
 * ending at a word boundary so "Sai" never matches "Saira". Returns null for unknown names.
 */
export function matchPerson(text: string, people: PersonRef[]): { person: PersonRef; spelling: string } | null {
  const nt = norm(text);
  const spellings = people.flatMap((p) => [p.name, ...p.aliases].map((s) => ({ p, s })));
  spellings.sort((a, b) => b.s.length - a.s.length);
  for (const { p, s } of spellings) {
    const ns = norm(s);
    if (nt.startsWith(ns) && !/[a-z]/.test(nt.charAt(ns.length))) return { person: p, spelling: s };
  }
  return null;
}

export const isIgnored = (text: string) => IGNORED.includes(norm(text).split(" ")[0].replace(/[^a-z]/g, ""));
