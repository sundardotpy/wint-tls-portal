// Swaps the handles the model asked by for the real customer identifiers. The model never sees the real value.

/** Replaces a handle in an argument with the value the server holds for it. */
export function substituteHandles(args: Record<string, unknown>, values: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    out[key] = substituteValue(value, values);
  }
  return out;
}

function substituteValue(value: unknown, values: Record<string, string>): unknown {
  if (typeof value === "string") {
    if (values[value] !== undefined) return values[value];
    // A handle inside a longer string: "repayment for primary" becomes "repayment for 9845465983".
    let out = value;
    for (const [handle, real] of Object.entries(values)) {
      out = out.replace(new RegExp(`\\b${handle}\\b`, "g"), real);
    }
    return out;
  }
  if (Array.isArray(value)) return value.map((v) => substituteValue(v, values));
  if (value && typeof value === "object") return substituteHandles(value as Record<string, unknown>, values);
  return value;
}
