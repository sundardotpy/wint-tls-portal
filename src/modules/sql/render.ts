// Fills {{placeholders}} in a SQL template. Safety is built in, because the result is copied into a console
// that runs against live data:
//   - every value is validated by its kind (text, phone, int) before it gets near the SQL
//   - text and phone values may only sit inside single quotes in the template, and every ' in them is doubled
//   - backslashes and control characters are rejected (a backslash can break out of a string on some databases)
//   - the template is substituted in one pass, so a value that looks like {{another}} is never expanded
import type { ParamDef, ParamKind, Risk } from "./types";

export type Values = Record<string, string>;
export type Check = { ok: true; value: string } | { ok: false; error: string };

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

export function placeholders(sql: string): string[] {
  return [...new Set([...sql.matchAll(PLACEHOLDER)].map((m) => m[1]))];
}

const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/;

const RULES: Record<ParamKind, (raw: string) => Check> = {
  text(raw) {
    const t = raw.trim();
    if (CONTROL.test(t)) return { ok: false, error: "Remove line breaks and control characters" }; // reject, do not quietly fix
    const v = t.replace(/ {2,}/g, " ");
    if (!v) return { ok: false, error: "Required" };
    if (v.length > 120) return { ok: false, error: "Too long (120 characters at most)" };
    if (v.includes("\\")) return { ok: false, error: "Backslashes are not allowed" };
    return { ok: true, value: v };
  },
  phone(raw) {
    const v = raw.replace(/[\s\-().]/g, "");
    if (!v) return { ok: false, error: "Required" };
    if (!/^\+?\d{8,15}$/.test(v)) return { ok: false, error: "Use digits only, 8 to 15 of them, with an optional leading +" };
    return { ok: true, value: v };
  },
  /** Account numbers and similar: digits only, any length from 6 to 30, leading zeros kept (never turned into a number). */
  digits(raw) {
    const v = raw.replace(/[\s-]/g, "");
    if (!v) return { ok: false, error: "Required" };
    if (!/^\d{6,30}$/.test(v)) return { ok: false, error: "Digits only, 6 to 30 of them" };
    return { ok: true, value: v };
  },
  int(raw) {
    const v = raw.trim();
    if (!v) return { ok: false, error: "Required" };
    if (!/^\d{1,18}$/.test(v)) return { ok: false, error: "Digits only" };
    return { ok: true, value: v };
  },
};

export function validateParam(def: ParamDef, raw: string | undefined): Check {
  return RULES[def.kind](raw ?? "");
}

/** Template problems, found when the template is saved or tested rather than when someone is mid-fix on a customer. */
export function lintTemplate(sql: string, defs: ParamDef[], opt: { allowUnused?: boolean } = {}): string[] {
  const problems: string[] = [];
  const keys = new Set(defs.map((d) => d.key));
  const used = placeholders(sql);
  for (const p of used) if (!keys.has(p)) problems.push(`{{${p}}} has no parameter definition`);
  for (const d of defs) {
    if (!used.includes(d.key)) { if (!opt.allowUnused) problems.push(`parameter ${d.key} is not used in the SQL`); continue; }
    if (d.kind === "text" || d.kind === "phone") {
      // every occurrence of a text or phone placeholder must be wrapped in single quotes
      // a fixed "." may follow the value inside the quotes ('{{phone}}.'), for numbers that are stored with a trailing dot
      const bare = new RegExp(`(^|[^'])\\{\\{\\s*${d.key}\\s*\\}\\}|\\{\\{\\s*${d.key}\\s*\\}\\}(?!\\.*')`);
      if (bare.test(sql)) problems.push(`{{${d.key}}} is a ${d.kind} value, so it must sit inside single quotes: '{{${d.key}}}'`);
    }
  }
  return problems;
}

/**
 * A "read" template skips the check and confirmation steps, so it must really be a single SELECT.
 * This stops a write that was filed as a lookup from slipping through.
 */
export function lintRisk(sql: string, risk: Risk): string[] {
  if (risk !== "read") return [];
  const body = sql.trim().replace(/;\s*$/, "");
  const problems: string[] = [];
  if (!/^(select|with)\b/i.test(body)) problems.push("a lookup query must start with SELECT");
  if (body.includes(";")) problems.push("a lookup query must be a single statement");
  if (/\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|merge|call|exec|execute|copy)\b/i.test(body)) problems.push("a lookup query must not contain a write or DDL keyword");
  return problems;
}

export type Rendered = { ok: true; sql: string } | { ok: false; errors: Record<string, string> };

/** With allowUnused (used for the check query) only the parameters that appear in the SQL are needed. */
export function render(sql: string, defs: ParamDef[], values: Values, opt: { allowUnused?: boolean } = {}): Rendered {
  const problems = lintTemplate(sql, defs, opt);
  if (problems.length) return { ok: false, errors: { _template: problems.join("; ") } };

  const errors: Record<string, string> = {};
  const clean: Record<string, string> = {};
  const used = new Set(placeholders(sql));
  for (const d of defs.filter((x) => used.has(x.key))) {
    const r = validateParam(d, values[d.key]);
    if (r.ok) clean[d.key] = r.value;
    else errors[d.key] = r.error;
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, sql: sql.replace(PLACEHOLDER, (_, k: string) => clean[k].replace(/'/g, "''")) };
}

/** The same SQL with the empty fields left visible as {{name}}, for the live preview before everything is filled in. */
export function previewSql(sql: string, defs: ParamDef[], values: Values): string {
  const clean: Record<string, string> = {};
  for (const d of defs) {
    const r = validateParam(d, values[d.key]);
    if (r.ok) clean[d.key] = r.value;
  }
  return sql.replace(PLACEHOLDER, (m, k: string) => (k in clean ? clean[k].replace(/'/g, "''") : m));
}
