// Button, and buttonClass for links that should look like one.
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost";
type Size = "md" | "sm";
const V: Record<Variant, string> = {
  primary: "bg-ink text-surface hover:opacity-90 disabled:opacity-60",
  secondary: "bg-surface text-ink border border-line hover:bg-sunken",
  ghost: "text-brand-700 hover:bg-brand-50",
};

// Sizes live here: a smaller height or padding passed in className would lose to the base classes.
const S: Record<Size, string> = {
  md: "min-h-10 gap-2 rounded-[14px] px-4 text-sm",
  sm: "min-h-8 gap-1.5 rounded-full px-3 text-[12px] pointer-coarse:min-h-10",
};

export function buttonClass(variant: Variant = "secondary", className?: string, size: Size = "md") {
  return cn(
    "inline-flex items-center justify-center font-semibold transition-[background-color,opacity,transform] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
    S[size],
    V[variant],
    className,
  );
}

export function Button({ variant = "secondary", size = "md", className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, className, size)} {...props} />;
}
