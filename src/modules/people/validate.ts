// Rules for changing the CX list, kept apart from the database code so they can be tested.
import { z } from "zod";
import { LEVELS, TEAMS } from "./types";

/** Only the CX floor can be added here: associates and TLs. Other teams are listed but managed elsewhere. */
const FLOOR = ["ir", "tl"] as const;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-04.");
const name = z.string().trim().min(2, "Enter the full name.").max(80);

export const AddPerson = z.object({
  name,
  team: z.enum(FLOOR),
  level: z.enum(LEVELS).nullable(),
  tlId: z.number().int().positive().nullable(),
  joinedOn: isoDate.nullable(),
  /** How the roster sheet spells this name, when it differs. */
  sheetName: z.string().trim().max(80).nullable(),
}).refine((v) => v.team === "ir" || v.tlId === null, { message: "Only associates report to a TL.", path: ["tlId"] });

export const EditPerson = z.object({
  id: z.number().int().positive(),
  team: z.enum(TEAMS),
  level: z.enum(LEVELS).nullable(),
  tlId: z.number().int().positive().nullable(),
  joinedOn: isoDate.nullable(),
}).refine((v) => v.team === "ir" || v.tlId === null, { message: "Only associates report to a TL.", path: ["tlId"] });

export const DisablePerson = z.object({
  id: z.number().int().positive(),
  kind: z.enum(["left_company", "moved_department"]),
  movedTo: z.string().trim().max(60).nullable(),
  effectiveOn: isoDate,
  note: z.string().trim().max(300).nullable(),
}).refine((v) => v.kind !== "moved_department" || !!v.movedTo, { message: "Say which department they moved to.", path: ["movedTo"] });

/** Why a person cannot be disabled yet, or null when they can. */
export function disableBlocker(p: { team: string; reports: number; name: string }): string | null {
  return p.team === "tl" && p.reports > 0
    ? `${p.name} still has ${p.reports} associate${p.reports === 1 ? "" : "s"} reporting to them. Move ${p.reports === 1 ? "that person" : "them"} to another TL first.`
    : null;
}

export function normalizeName(n: string): string {
  return n.trim().replace(/\s+/g, " ");
}
