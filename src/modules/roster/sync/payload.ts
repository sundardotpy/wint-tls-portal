// The webhook body. Small and flat on purpose: a person's name, the cell text exactly as on the sheet for that
// day, and the cell colour. The server does all the interpreting (tags, late, half days, channels).
import { z } from "zod";
import type { Fill } from "./parse";

const Rgb = z.object({ red: z.number().min(0).max(1).optional(), green: z.number().min(0).max(1).optional(), blue: z.number().min(0).max(1).optional() });

/** Either a one letter code or the sheet's own colour object ({"red":1} for red; a missing part means 0). */
const Colour = z.union([z.enum(["W", "R", "H", "Y", "P", "M"]), Rgb]);

export const Row = z.object({
  n: z.string().trim().min(1).max(60),       // person as the sheet spells them: "Sundarr", "Priya Darshini"
  t: z.string().max(200).default(""),        // the cell text for that day; empty = week off
  c: Colour.optional(),                      // cell colour; leave out for white or light green
});

export const Day = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rows: z.array(Row).min(1).max(150),
});

export const Payload = z.object({
  source: z.string().max(40).default("webhook"),
  dryRun: z.boolean().default(false),
  days: z.array(Day).min(1).max(8),
});

export type RowInput = z.infer<typeof Row>;
export type PayloadInput = z.infer<typeof Payload>;

/** W white or light green (normal day), R leave, H half day, Y extra day, P sabbatical, M maternity. */
const LETTER: Record<string, Fill> = {
  W: undefined,
  R: { red: 1 },
  H: { green: 1 },
  Y: { red: 1, green: 1 },
  P: { red: 0.91764706, green: 0.81960785, blue: 0.8627451 },
  M: { red: 1, green: 0.6 },
};

export function toFill(c: RowInput["c"]): Fill {
  return typeof c === "string" ? LETTER[c] : c;
}
