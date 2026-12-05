import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "neutral" | "danger" | "ghost" | "success";
  size?: "sm" | "md" | "lg" | "icon";
  block?: boolean;
}

const VARIANTS = {
  primary:
    "bg-brand-cobalt text-white hover:bg-brand-cobalt-hover shadow-[0_8px_18px_rgba(0,74,198,0.16)]",
  neutral: "bg-surface text-fg border border-border hover:border-border-strong hover:bg-bg-muted",
  danger: "bg-danger text-white hover:bg-danger-hover shadow-card",
  ghost: "bg-transparent text-fg-muted hover:bg-bg-muted hover:text-fg",
  success: "bg-success text-white hover:brightness-95 shadow-card",
};

const SIZES = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-xs min-h-[40px]",
  lg: "h-11 px-5 text-sm",
  icon: "size-10 p-0",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "neutral", size = "md", block, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all cursor-pointer",
          "disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-cobalt",
          VARIANTS[variant],
          SIZES[size],
          block && "w-full",
          className
        )}
        {...props}
      >
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
