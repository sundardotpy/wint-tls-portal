// Button, and buttonClass for links that should look like one.
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost";
const V: Record<Variant, string> = {
  primary: "bg-ink text-surface hover:opacity-90 disabled:opacity-60",
  secondary: "bg-surface text-ink border border-line hover:bg-sunken",
  ghost: "text-brand-700 hover:bg-brand-50",
};

export function buttonClass(variant: Variant = "secondary", className?: string) {
  return cn(
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-[14px] px-4 text-sm font-semibold transition-[background-color,opacity,transform] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
    V[variant],
    className,
  );
}

export function Button({ variant = "secondary", className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}
