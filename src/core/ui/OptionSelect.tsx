"use client";
// A select from a list of options, on shadcn's Select.
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "cn";

export type Option = { value: string; label: string };

/** Radix keeps "" for "nothing picked", so an option with an empty value travels under this name. */
const NONE = "__none__";

/** Controlled with value and onChange, or left to a form with name and defaultValue. */
export function OptionSelect({ value, defaultValue, onChange, options, name, required, placeholder, size = "md", className, "aria-label": label }: {
  options: Option[]; value?: string; defaultValue?: string; onChange?: (v: string) => void; name?: string; required?: boolean;
  placeholder?: string; size?: "md" | "sm"; className?: string; "aria-label"?: string;
}) {
  const hasNone = options.some((o) => o.value === "");
  const inner = (v: string | undefined) => (v === "" && hasNone ? NONE : v);
  return (
    <Select value={inner(value)} defaultValue={inner(defaultValue)} onValueChange={(v) => onChange?.(v === NONE ? "" : v)} name={name} required={required}>
      <SelectTrigger aria-label={label} size={size === "sm" ? "sm" : "default"} className={cn("w-full", className)}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent position="popper" className="max-h-72">
        {options.map((o) => <SelectItem key={o.value} value={o.value || NONE}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
