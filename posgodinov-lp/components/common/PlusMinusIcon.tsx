import { cn } from "@/lib/utils";

export function PlusMinusIcon({
  open,
  className,
}: {
  open: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("relative block h-[18px] w-[18px]", className)}
    >
      <span className="absolute left-1/2 top-1/2 h-[2px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-current" />
      <span
        className={cn(
          "absolute left-1/2 top-1/2 h-[14px] w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-current transition-all duration-[240ms] ease-[cubic-bezier(0.2,0.8,0.2,1)]",
          open ? "rotate-90 scale-y-0 opacity-0" : "rotate-0 scale-y-100 opacity-100"
        )}
      />
    </span>
  );
}
