// A label, its number and an optional note, in a card.
import { cn } from "cn";
import { Card } from "@/components/ui/card";

export function Stat({ value, label, note, alert, className }: { value: React.ReactNode; label: string; note?: React.ReactNode; alert?: boolean; className?: string }) {
  return (
    <Card className={cn("motion-item gap-0 px-4 py-3.5", alert && "border-leave bg-leave-bg", className)} role={alert ? "alert" : undefined}>
      <p className="text-[12.5px] font-medium leading-4 text-ink-3">{label}</p>
      <p className={cn("mt-1 text-[28px] font-semibold leading-[1.2] tracking-[-0.022em] tabular-nums", alert && "text-leave")}>{value}</p>
      {note && <p className="mt-1 text-xs leading-5 text-ink-2">{note}</p>}
    </Card>
  );
}
