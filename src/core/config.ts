// Settings saved on the admin page, read with a fallback to the environment variable of the same name. Values are encrypted in
// admin_settings. If the database or the decryption fails, the environment variable is used, so a bad row never takes a feature down.
import "server-only";
import { pool } from "./db";
import { decryptKey, encryptKey } from "./ai-keys";
import { SETTINGS, last4 } from "./config-defs";

/** The value to use: what the admin page saved, else the environment variable, else undefined. */
export async function getSetting(key: string): Promise<string | undefined> {
  try {
    const r = await pool.query("select value_enc from admin_settings where key = $1", [key]);
    const saved = r.rowCount ? decryptKey(r.rows[0].value_enc) : null;
    if (saved) return saved;
  } catch { /* fall through to the environment */ }
  return process.env[key] || undefined;
}

/** Batch-loads multiple settings in one query, falling back to environment variables for any missing key. */
export async function getSettings(keys: string[]): Promise<Record<string, string | undefined>> {
  const out: Record<string, string | undefined> = {};
  for (const k of keys) out[k] = process.env[k] || undefined;
  if (!keys.length) return out;
  try {
    const r = await pool.query("select key, value_enc from admin_settings where key = any($1)", [keys]);
    for (const row of r.rows as { key: string; value_enc: string }[]) {
      const saved = decryptKey(row.value_enc);
      if (saved) out[row.key] = saved;
    }
  } catch { /* fall through to the environment */ }
  return out;
}

export async function setSetting(key: string, value: string, by: string) {
  await pool.query(
    `insert into admin_settings (key, value_enc, updated_by) values ($1, $2, $3)
     on conflict (key) do update set value_enc = excluded.value_enc, updated_by = excluded.updated_by, updated_at = now()`,
    [key, encryptKey(value), by],
  );
}

export async function clearSetting(key: string) {
  await pool.query("delete from admin_settings where key = $1", [key]);
}

export type SettingStatus = {
  key: string; source: "admin" | "env" | "none";
  /** Shown for plain settings only; secrets show last4. */
  value: string | null; last4: string | null; updatedAt: string | null; updatedBy: string | null;
};

/** Where each setting comes from right now, without ever returning a secret. */
export async function settingStatuses(): Promise<Record<string, SettingStatus>> {
  const rows = (await pool.query("select key, value_enc, updated_by, updated_at from admin_settings")).rows as { key: string; value_enc: string; updated_by: string; updated_at: string }[];
  const saved = new Map(rows.map((r) => [r.key, r]));
  const out: Record<string, SettingStatus> = {};
  for (const def of SETTINGS) {
    const row = saved.get(def.key);
    const fromRow = row ? decryptKey(row.value_enc) : null;
    const value = fromRow ?? process.env[def.key] ?? null;
    out[def.key] = {
      key: def.key, source: fromRow ? "admin" : process.env[def.key] ? "env" : "none",
      value: value && !def.secret ? value : null, last4: value && def.secret ? last4(value) : null,
      updatedAt: fromRow && row ? new Date(row.updated_at).toISOString() : null, updatedBy: fromRow && row ? row.updated_by : null,
    };
  }
  return out;
}
