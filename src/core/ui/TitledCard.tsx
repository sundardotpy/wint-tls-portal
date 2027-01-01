// A card with a heading and an optional line under it.
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";

export function TitledCard({ title, hint, children, className }: { title?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={className}>
      {title && <CardHeader><h2 className="text-[15px] font-semibold">{title}</h2>{hint && <CardDescription className="text-[13px] leading-5">{hint}</CardDescription>}</CardHeader>}
      <CardContent className="flex min-w-0 flex-1 flex-col gap-4">{children}</CardContent>
    </Card>
  );
}
