// Small coloured label chips for statuses, levels and risks.
import { cn } from "./cn";

export type TagKind =
  | "leave" | "half" | "extra" | "sabbatical" | "maternity"
  | "shift" | "late" | "neutral" | "edited" | "tl" | "warn";

const STYLES: Record<TagKind, string> = {
  leave: "bg-leave-bg text-leave",
  half: "bg-half-bg text-half",
  extra: "bg-extra-bg text-extra",
  sabbatical: "bg-sabbatical-bg text-sabbatical",
  maternity: "bg-maternity-bg text-maternity",
  shift: "bg-shift-bg text-shift",
  late: "bg-late-bg text-late",
  neutral: "bg-sunken text-ink-2",
  edited: "bg-brand-50 text-brand-700",
  tl: "bg-ink text-surface",
  warn: "bg-extra-bg text-extra",
};

export function Tag({ kind = "neutral", children, className, title }: { kind?: TagKind; children: React.ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-4", STYLES[kind], className)}>
      {children}
    </span>
  );
}

/** L1 / L2 next to an associate's name. Renders nothing when the level is unknown (the public page hides it). */
export function LevelTag({ level }: { level: string | null | undefined }) {
  if (!level) return null;
  return <span title={`Level ${level.slice(1)}`} className="inline-flex shrink-0 items-center rounded-md bg-sunken px-1.5 text-[10px] font-semibold leading-4 text-ink-2">{level}</span>;
}

export const STATUS_TAG: Record<string, TagKind> = {
  leave: "leave",
  half_day: "half",
  extra_day: "extra",
  sabbatical: "sabbatical",
  maternity: "maternity",
  week_off: "neutral",
};
