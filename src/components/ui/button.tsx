import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full text-[13px] font-medium whitespace-nowrap transition-[background-color,opacity,transform] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-card hover:bg-brand-700 dark:hover:bg-primary/90",
        destructive:
          "bg-destructive text-on-brand hover:bg-destructive/90",
        outline:
          "border bg-card shadow-card hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost:
          "text-brand-700 hover:bg-brand-50",
        /* An icon button or a quiet row: grey until you point at it. */
        quiet:
          "text-muted-foreground hover:bg-ink/5 hover:text-foreground",
        link: "min-h-0 px-0 text-brand-700 underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-8 px-3.5 pointer-coarse:min-h-10",
        sm: "min-h-7 gap-1.5 px-[11px] text-xs pointer-coarse:min-h-10 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "min-h-10 px-5 text-sm",
        icon: "size-8 pointer-coarse:size-10",
        "icon-sm": "size-8 rounded-md pointer-coarse:size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
