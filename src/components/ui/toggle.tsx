"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Toggle as TogglePrimitive } from "radix-ui"

const toggleVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors outline-none hover:bg-muted hover:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[state=on]:bg-accent data-[state=on]:text-accent-foreground dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        outline:
          "border border-input bg-card text-muted-foreground hover:bg-accent hover:text-accent-foreground data-[state=on]:border-line-strong data-[state=on]:bg-fill data-[state=on]:text-foreground",
        /* A round chip that turns grey when it is on: filters and yes/no picks in a list. */
        chip: "rounded-full border border-input bg-card text-ink-3 shadow-card hover:bg-card hover:text-foreground data-[state=on]:bg-fill data-[state=on]:text-foreground data-[state=on]:shadow-none",
      },
      size: {
        default: "h-9 min-w-9 px-3 text-[13px] pointer-coarse:h-10",
        sm: "h-[30px] min-w-8 px-3 text-xs pointer-coarse:h-10",
        lg: "h-10 min-w-10 px-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Toggle({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle, toggleVariants }
