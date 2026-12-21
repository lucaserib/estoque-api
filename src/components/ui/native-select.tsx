import * as React from "react"
import { ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { alturaDeCampo, type AlturaDeCampo } from "./input"

export interface SelectNativoProps extends React.ComponentProps<"select"> {
  altura?: AlturaDeCampo
  classeDoContorno?: string
}

const SelectNativo = React.forwardRef<HTMLSelectElement, SelectNativoProps>(
  ({ className, altura = "default", classeDoContorno, children, ...props }, ref) => (
    <div className={cn("relative min-w-0", classeDoContorno)}>
      <select
        ref={ref}
        className={cn(
          "w-full appearance-none rounded-lg border border-input bg-card pl-3 pr-9 text-base text-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive md:text-sm",
          alturaDeCampo(altura),
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 z-20 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  )
)
SelectNativo.displayName = "SelectNativo"

export { SelectNativo }
