import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Eyebrow({
  children,
  dark = false,
  className,
}: {
  children: ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span
        aria-hidden="true"
        className={cn("h-2 w-2 rounded-[2px]", dark ? "bg-white" : "bg-[#0F172A]")}
      />
      <span
        className={cn(
          "font-mono text-[11px] font-bold uppercase tracking-[0.08em] sm:text-[12px]",
          dark ? "text-white" : "text-[#0F172A]"
        )}
      >
        {children}
      </span>
    </div>
  );
}
