// Turns one cell of the "Roster CX Team" sheet into a roster entry. Pure functions, no I/O, so the
// rules are unit tested. The same rules are used by scripts/seed_from_sheet.py for the local seed.

export type Team = "ir" | "tl" | "quality" | "operations" | "lnd" | "leadership";
export type Status = "working" | "leave" | "half_day" | "sabbatical" | "maternity" | "extra_day" | "week_off";
export type Half = "full" | "first_half" | "second_half";
export type Channel = "chat" | "email" | "calls" | "orm" | "sip" | "repayment";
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
  if (near(r, 0.918, 0.02) && near(g, 0.82, 0.02) && near(b, 0.863, 0.02)) return "sabbatical"; // pink
  if (near(r, 1) && near(g, 0.6, 0.05) && near(b, 0)) return "maternity"; // orange
  return "working";
}

const CH_TL: Record<string, Channel> = { bot: "chat", email: "email", emails: "email", calls: "calls", orm: "orm" };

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
  const shift = t.includes("12-9") ? "12_to_9" : "standard";
  let availability: Half = /1st half|first half/.test(low) ? "first_half" : /2nd half|second half/.test(low) ? "second_half" : "full";
  let status = statusFromFill(fill);
  if (status === "leave" && availability !== "full") status = "half_day";
  if (availability !== "full" && status === "working") status = "half_day";
  if (status !== "half_day") availability = "full"; // the database only allows a half on half days

  const rest = norm(t).startsWith(norm(spelling)) ? t.slice(spelling.replace(/\s+/g, " ").trim().length) : t;
  const toks = rest.replace(/\(12-9\)|\bL\d\b|avl in (1st|2nd|first|second) half/gi, " ").match(/[A-Za-z]+/g) ?? [];
  const isLate = toks.some((x) => x === "L" || x === "EL");

  const channels = new Set<Channel>();
  if (team === "tl") {
    for (const m of t.matchAll(/\((.*?)\)/g)) {
      for (const x of m[1].split(/[,&/]/)) {
        const c = CH_TL[x.trim().toLowerCase()];
        if (c) channels.add(c);
      }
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
    }
    if (channels.size === 0 && ["working", "extra_day", "half_day"].includes(status)) channels.add("chat"); // untagged IRs sit on chat
  }
  const off = ["leave", "sabbatical", "maternity", "week_off"].includes(status);
  return {
    shift, status, availability, isLate,
    channels: off ? [] : [...channels].sort(),
    note: low.includes("swap") ? "Swap" : null,
  };
}

export type PersonRef = { id: number; name: string; team: Team; aliases: string[] };

/** Names that are still on old sheet rows but have left; skipped without a warning. */
export const RESIGNED = ["anusha"];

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

export const isResigned = (text: string) => RESIGNED.includes(norm(text).split(" ")[0].replace(/[^a-z]/g, ""));
