// Loads the query templates and flags any template that fails its checks.
import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/core/db";
import { lintRisk, lintTemplate } from "./render";
import type { SqlTemplate } from "./types";

const Param = z.object({
  key: z.string().regex(/^[A-Za-z0-9_]+$/),
  label: z.string().min(1),
  kind: z.enum(["text", "phone", "int", "digits"]),
  example: z.string().optional(),
});

export type TemplateProblem = { key: string; problems: string[] };

/** Active templates. A template that fails validation or the safety lint is held back and reported, never shown. */
export async function getTemplates(): Promise<{ templates: SqlTemplate[]; problems: TemplateProblem[] }> {
  const r = await db.execute(sql`
    select id::int as id, key, title, description, category, risk::text as risk, params, sql_text as "sqlText",
           check_sql as "checkSql", notes
      from sql_templates where is_active order by position, title`);
  const templates: SqlTemplate[] = [];
  const problems: TemplateProblem[] = [];
  for (const x of r.rows as Record<string, unknown>[]) {
    const key = String(x.key);
    const params = z.array(Param).safeParse(x.params);
    if (!params.success) { problems.push({ key, problems: ["parameter definitions are invalid"] }); continue; }
    const risk = x.risk as SqlTemplate["risk"];
    const found = [
      ...lintTemplate(String(x.sqlText), params.data),
      ...lintRisk(String(x.sqlText), risk),
      ...(x.checkSql ? lintTemplate(String(x.checkSql), params.data, { allowUnused: true }).map((p) => `check query: ${p}`) : []),
    ];
    if (found.length) { problems.push({ key, problems: found }); continue; }
    templates.push({
      id: Number(x.id), key, title: String(x.title), description: String(x.description ?? ""), category: String(x.category),
      risk, params: params.data, sql: String(x.sqlText),
      checkSql: x.checkSql ? String(x.checkSql) : null, notes: x.notes ? String(x.notes) : null,
    });
  }
  return { templates, problems };
}
