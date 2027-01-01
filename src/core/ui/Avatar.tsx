// Round avatar: the person's profile photo, or their initials.
import { cn } from "cn";

export const initials = (n: string) =>
  n.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** Profile picture when we have one; initials sit underneath as the fallback if it is missing or fails to load. */
export function Avatar({ name, src, strong, size = 28, className }: { name: string; src?: string | null; strong?: boolean; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size <= 28 ? 11 : 13 }}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold",
        strong ? "bg-brand-600 text-on-brand" : "bg-sunken text-ink-2",
        className,
      )}
    >
      {initials(name)}
      {/* A background, not an <img>: a dead link then shows the initials instead of a broken picture. */}
      {src && <span className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url("${src}")` }} />}
    </span>
  );
}
