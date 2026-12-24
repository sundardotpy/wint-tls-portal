"use client";
// The search box used above every list.
import { Search } from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";

export function SearchInput({ value, onChange, label, className, ...props }:
  Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> & { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
      <Input type="search" enterKeyHint="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} className="pl-10" {...props} />
    </div>
  );
}
