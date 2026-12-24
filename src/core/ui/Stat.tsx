// One number with its label under it, in a card.
import { cn } from "cn";
import { Card } from "@/components/ui/card";

export function Stat({ value, label, className }: { value: React.ReactNode; label: string; className?: string }) {
  return (
    <Card className={cn("gap-0 px-4 py-3", className)}>
      <p className="text-[26px] font-light leading-8 tabular-nums md:text-[28px] md:leading-9">{value}</p>
      <p className="text-xs text-ink-2">{label}</p>
    </Card>
  );
}
