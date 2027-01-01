import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const alertVariants = cva(
  "flex w-full items-start gap-2.5 rounded-lg border px-4 py-3 text-[13px] leading-5 font-medium [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-card text-muted-foreground",
        success: "border-transparent bg-brand-50 text-brand-700",
        warning: "border-transparent bg-extra-bg text-extra",
        destructive: "border-transparent bg-leave-bg text-leave",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

/** `role` defaults to alert, which a screen reader reads out at once; pass role="status" for news that can wait. */
function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Alert }
