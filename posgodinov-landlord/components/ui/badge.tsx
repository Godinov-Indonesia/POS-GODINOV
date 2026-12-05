import * as React from "react";
import { cn } from "@/lib/utils";

const TONE = {
  neutral: "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]",
  info: "bg-[#EFF6FF] text-[#004AC6] border-[#BFDBFE]",
  success: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
  warning: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
  danger: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
} as const;

export type BadgeTone = keyof typeof TONE;

export function Badge({
  tone = "neutral",
  icon: Icon,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
        TONE[tone],
        className
      )}
      {...props}
    >
      {Icon && <Icon className="size-3 shrink-0" />}
      {children}
    </span>
  );
}
