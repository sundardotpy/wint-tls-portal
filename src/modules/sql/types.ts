// Shapes of SQL templates, parameters and risk levels.
export type ParamKind = "text" | "phone" | "int" | "digits";
export type Risk = "read" | "update" | "delete";

export type ParamDef = {
  key: string;        // the {{key}} placeholder in the SQL
  label: string;
  kind: ParamKind;
  example?: string;
};

export type SqlTemplate = {
  id: number;
  key: string;
  title: string;
  description: string;
  category: string;
  risk: Risk;
  params: ParamDef[];
  sql: string;               // the statement(s) with {{placeholders}}
  checkSql: string | null;   // a read-only query to run first, to see exactly who the change will hit
  notes: string | null;
};
