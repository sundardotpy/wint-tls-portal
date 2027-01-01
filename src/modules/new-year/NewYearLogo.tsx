"use client";
// Laid over a Wint logo in January 2027: a soft pulse and two small stars. A click plays the New Year greeting again (NewYear.tsx).
import { cn } from "cn";
import "./new-year.css";

export function NewYearLogo({ className }: { className: string }) {
  return (
    <button type="button" title="Play the New Year greeting" aria-label="Play the New Year greeting" className={cn("ny-star absolute", className)}
      onClick={() => window.dispatchEvent(new Event("wtl:new-year"))} />
  );
}
