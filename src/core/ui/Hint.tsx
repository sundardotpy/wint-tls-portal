"use client";
// A tooltip on a button or link. The child still needs its own aria-label when it is only an icon.
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export function Hint({ text, side, children }: { text: React.ReactNode; side?: "top" | "right"; children: React.ReactElement }) {
  if (!text) return children;
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent side={side} className="max-w-72">{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
