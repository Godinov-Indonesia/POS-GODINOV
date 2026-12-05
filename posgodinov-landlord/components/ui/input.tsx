import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  label?: string;
  hint?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", error, label, hint, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    const inputNode = (
      <input
        id={inputId}
        type={type}
        ref={ref}
        className={cn(
          "flex h-10 w-full rounded-xl border border-border bg-surface px-3 py-2 text-xs text-fg shadow-[0_1px_1px_rgba(15,23,42,0.02)]",
          "placeholder:text-fg-subtle transition-colors",
          "hover:border-border-strong focus:border-brand-cobalt focus:outline-none focus:ring-2 focus:ring-brand-cobalt/10",
          "disabled:cursor-not-allowed disabled:opacity-50",
          error && "border-danger focus:border-danger focus:ring-danger",
          className
        )}
        {...props}
      />
    );

    if (!label && !hint) {
      return inputNode;
    }

    return (
      <div className="w-full">
        {label && (
          <label htmlFor={inputId} className="block text-xs font-medium text-fg mb-1.5">
            {label}
          </label>
        )}
        {inputNode}
        {hint && (
          <p className="mt-1 text-[11px] text-fg-subtle">{hint}</p>
        )}
      </div>
    );
  }
);
Input.displayName = "Input";
