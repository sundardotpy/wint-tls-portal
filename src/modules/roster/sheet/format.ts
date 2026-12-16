// The standard shape of one roster cell. OpenCode Go is told to answer in it, its answer is checked against it, and the
// written rules (parse.ts) produce the same shape. Change what a tag means here and in parse.ts together.
import { z } from "zod";
import { CHANNELS } from "@/core/channels";

const SHEET_STATUSES = ["working", "leave", "half_day", "extra_day", "maternity"] as const;

export const CellReading = z.object({
  i: z.number().int(),
  /** A blank cell is a week off and is never asked. */
  status: z.enum(SHEET_STATUSES),
  /** The half the person IS working, on a half day or an extra half day. */
  availability: z.enum(["full", "first_half", "second_half"]),
  shift: z.enum(["standard", "12_to_9"]),
  isLate: z.boolean(),
  channels: z.array(z.enum(CHANNELS)),
});

export const FORMAT_PROMPT = `You read cells from a support team's roster sheet. Each item has the person's team, the tags written after their name, and the cell colour.

status comes from the colour: #ff0000 red = leave; #00ff00 green = half_day; #ffff00 yellow = extra_day; #ff9900 orange = maternity. White, light green, light yellow, light blue, pink, grey and every other colour = working.
availability is the half the person IS working: "avl in 1st half", "working @ 1st half" or "(2nd half)". On a working or red cell a written half makes the status half_day. On a yellow cell it stays extra_day with that half (an extra half day). Otherwise availability is "full".
"extra half" = status extra_day; availability "full" if no half is named.
shift: "12-9" = 12_to_9, otherwise standard. L1 and L2 are levels, not tags.
isLate: a tag L or EL.
channels for team ir: E or EL = email, C = calls, SIP = sip, ORM = orm, Repayment = repayment, BOT = chat, MLD = mld (calls explaining MLD bonds to interested people). An ir who is working, on a half day or on an extra day with no channel tag is on chat.
channels for team tl: BOT = chat, Email = email, Calls = calls, ORM = orm, MLD = mld. Nothing is added.
Other teams have no channels. Anyone on leave or maternity has no channels.
"swap" and who it was with change nothing here.

Reply with JSON only, one entry per item with the same i, using exactly these values:
status: ${SHEET_STATUSES.join(", ")}
availability: full, first_half, second_half
shift: standard, 12_to_9
channels: ${CHANNELS.join(", ")}
{"cells":[{"i":0,"status":"working","availability":"full","shift":"standard","isLate":false,"channels":["chat"]}]}`;
