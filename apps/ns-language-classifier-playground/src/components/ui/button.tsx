import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Button({ className, variant, ...props }: ComponentProps<"button"> & { variant?: "ghost" }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
        variant === "ghost" ? "w-8 hover:bg-accent/50 hover:text-accent-foreground" : "bg-primary px-2.5 text-primary-foreground hover:bg-primary/90",
        className,
      )}
      {...props}
    />
  );
}
