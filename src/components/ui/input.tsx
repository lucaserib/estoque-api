import * as React from "react"

import { cn } from "@/lib/utils"

const alturasDeCampo = {
  sm: "h-8",
  default: "h-9",
  lg: "h-11",
} as const

export type AlturaDeCampo = keyof typeof alturasDeCampo

export function alturaDeCampo(altura: AlturaDeCampo = "default"): string {
  return alturasDeCampo[altura]
}

export interface InputProps extends React.ComponentProps<"input"> {
  altura?: AlturaDeCampo
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, inputMode, altura = "default", ...props }, ref) => {
    return (
      <input
        type={type}
        inputMode={inputMode ?? (type === "number" ? "decimal" : undefined)}
        className={cn(
          "flex w-full rounded-lg border border-input bg-card px-3 py-1 text-base text-foreground transition-colors duration-150 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive md:text-sm",
          alturaDeCampo(altura),
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
