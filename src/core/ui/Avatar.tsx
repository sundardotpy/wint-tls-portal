// Round avatar: the person's Slack photo, or their initials.
import { cn } from "./cn";

export const initials = (n: string) =>
  n.split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** Slack profile picture when we have one; initials sit underneath as the fallback if it is missing or fails to load. */
export function Avatar({ name, src, strong, size = 28, className }: { name: string; src?: string | null; strong?: boolean; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size <= 28 ? 11 : 13 }}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[34%] font-semibold",
        strong ? "bg-ink text-surface" : "bg-sunken text-ink-2",
        className,
      )}
    >
      {initials(name)}
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- small remote Slack avatars; next/image would need a host allowlist
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />
      )}
    </span>
  );
}
