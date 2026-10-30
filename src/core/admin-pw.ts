// The admin password check, kept apart from cookies and the database so it can be tested.
import { createHash, timingSafeEqual } from "node:crypto";

/** True when the typed password equals the expected one. Both are hashed first, so the comparison takes the same time whatever is typed. */
export function passwordMatches(typed: string, expected: string | undefined): boolean {
  if (!expected) return false;
  const a = createHash("sha256").update(typed).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
