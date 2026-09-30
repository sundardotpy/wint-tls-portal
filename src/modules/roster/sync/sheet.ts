// Minimal Google Sheets reader (service account, read only). Uses fetch and jose, no Google SDK.
import { SignJWT, importPKCS8 } from "jose";
import type { Fill } from "./parse";

export type ServiceAccount = { client_email: string; private_key: string };

export async function accessToken(sa: ServiceAccount): Promise<string> {
  const key = await importPKCS8(sa.private_key, "RS256");
  const jwt = await new SignJWT({ scope: "https://www.googleapis.com/auth/spreadsheets.readonly" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt()
    .setExpirationTime("55m")
    .sign(key);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!r.ok) throw new Error(`Google sign-in failed (${r.status}): ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).access_token as string;
}

const API = "https://sheets.googleapis.com/v4/spreadsheets";

async function get(token: string, url: string) {
  const r = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) {
    const hint = r.status === 403 || r.status === 404 ? " (is the sheet shared with the service account email?)" : "";
    throw new Error(`Google Sheets ${r.status}${hint}: ${(await r.text()).slice(0, 200)}`);
  }
  return r.json();
}

/** Cell text for a range, as displayed. Rows are trimmed at the last filled cell. */
export async function readValues(token: string, sheetId: string, range: string): Promise<string[][]> {
  const j = await get(token, `${API}/${sheetId}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`);
  return (j.values ?? []) as string[][];
}

export type GridCell = { text: string; fill: Fill };

/** Cell text and fill colour for a range; result[row][col] is always present (blank cells have empty text). */
export async function readGrid(token: string, sheetId: string, range: string, width: number): Promise<GridCell[][]> {
  const fields = encodeURIComponent("sheets.data.rowData.values(formattedValue,effectiveFormat.backgroundColor)");
  const j = await get(token, `${API}/${sheetId}?ranges=${encodeURIComponent(range)}&includeGridData=true&fields=${fields}`);
  const rows = (j.sheets?.[0]?.data?.[0]?.rowData ?? []) as { values?: { formattedValue?: string; effectiveFormat?: { backgroundColor?: Fill } }[] }[];
  return rows.map((row) =>
    Array.from({ length: width }, (_, i) => {
      const c = row.values?.[i];
      return { text: c?.formattedValue ?? "", fill: c?.effectiveFormat?.backgroundColor };
    }),
  );
}

/** 0-based column index to A1 letters. */
export function colLetter(n: number): string {
  let s = "";
  for (let x = n + 1; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}
