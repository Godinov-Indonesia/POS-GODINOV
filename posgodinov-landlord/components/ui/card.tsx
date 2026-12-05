import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-2xl border border-border bg-surface shadow-card", className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1 p-5", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("text-base font-semibold text-fg tracking-tight", className)} {...props} />;
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-xs text-fg-muted", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5 pt-0", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("flex items-center gap-2 border-t border-border p-5", className)} {...props} />
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        "group flex min-h-[128px] flex-col justify-between p-4 transition-all hover:-translate-y-0.5 hover:shadow-raised sm:min-h-[136px] sm:p-5",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.055em] text-fg-subtle">
          {label}
        </span>
        {Icon && (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-subtle text-accent transition-colors group-hover:bg-brand-cobalt group-hover:text-white">
            <Icon className="size-4" />
          </div>
        )}
      </div>
      <div className="mt-4">
        <div className="tnum truncate font-mono text-[23px] font-bold leading-none tracking-[-0.035em] text-fg sm:text-[25px]">
          {value}
        </div>
        {hint && <p className="mt-2 text-[11px] leading-relaxed text-fg-subtle sm:mt-2.5">{hint}</p>}
      </div>
    </Card>
  );
}
