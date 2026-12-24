// Swaps {{handle}} for the real customer identifier just before a source is called. The model never sees the real value.

/** A handle the server does not know is left as it is. A plain word ("mobile app") is never touched, only one in braces. */
export function substituteHandles<T>(value: T, handles: Record<string, string>): T {
  if (typeof value === "string") return value.replace(/\{\{\s*(\w+)\s*\}\}/g, (whole, h: string) => handles[h] ?? whole) as T;
  if (Array.isArray(value)) return value.map((v) => substituteHandles(v, handles)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substituteHandles(v, handles)])) as T;
  }
  return value;
}
