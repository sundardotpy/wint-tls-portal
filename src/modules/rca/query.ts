// The one database query an RCA can ask the TL to run: checked on the server, filled in for the TL's screen. Used by both sides.

export type DataCheck = {
  /** What the result will settle, in one line. */
  why: string;
  /** Holds {{handles}}, never a real customer value: this is what is saved. */
  sql: string;
  /** Tables or columns nobody has confirmed. */
  unconfirmed: string[];
};

const WRITE = /\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|merge|copy|call|do|vacuum)\b/i;

/** The query without its quoted strings and comments: words in those are not SQL. */
const withoutText = (sql: string) => sql.replace(/'(?:[^']|'')*'/g, "''").replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

/** Why a query cannot be shown, or null when it is one read-only statement. Text in quotes and comments does not count. */
export function sqlProblem(sql: string): string | null {
  const bare = withoutText(sql).trim();
  if (!/^(select|with)\b/i.test(bare)) return "The query must be a single SELECT (or WITH … SELECT).";
  if (WRITE.test(bare)) return "The query must only read. Name the /sql template in a next step when data has to be changed.";
  if (/;[\s\S]*\S/.test(bare.replace(/;\s*$/, ""))) return "Send one statement only.";
  if (sql.includes("…")) return "A masked value (…1234) cannot be used in a query. Use the {{handle}}, e.g. '{{mobile}}' or {{userid}}.";
  return null;
}

/** Tables in the query that are in none of the text we know tables from (the SQL skill and the /sql templates). */
export function unknownTables(sql: string, known: string): string[] {
  const text = withoutText(sql).replace(/\b(extract|substring|trim|overlay)\s*\([^()]*\)/gi, "");
  const ctes = new Set([...text.matchAll(/\b(\w+)\s+as\s+(?:not\s+)?(?:materialized\s+)?\(/gi)].map((m) => m[1].toLowerCase()));
  const used = [...text.matchAll(/\b(?:from|join)\s+(?:only\s+)?(?:\w+\.)?(\w+)\b(?!\s*\()/gi)].map((m) => m[1].toLowerCase());
  return [...new Set(used)].filter((t) => t !== "lateral" && !ctes.has(t) && !new RegExp(`\\b${t}\\b`, "i").test(known));
}

export const placeholders = (sql: string) => [...new Set([...sql.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))];

/** Fills what is known; an empty value stays a placeholder. Quotes are doubled, so a value cannot end its string. */
export function fillSql(sql: string, values: Record<string, string>): string {
  return sql.replace(/\{\{\s*(\w+)\s*\}\}/g, (whole, h: string) => values[h]?.trim().replace(/'/g, "''") || whole);
}
