import Image from "next/image";
import { cn } from "@/lib/utils";

export function Logo({
  variant = "wordmark",
  theme = "light",
  className,
  priority,
}: {
  variant?: "wordmark" | "icon";
  theme?: "light" | "dark";
  className?: string;
  priority?: boolean;
}) {
  if (variant === "icon") {
    return (
      <Image
        src="/brand/godinov-mark-navy.svg"
        alt="Godinov ERP"
        width={512}
        height={512}
        priority={priority}
        className={cn("size-8 shrink-0 object-contain", className)}
      />
    );
  }

  return (
    <Image
      src={
        theme === "dark"
          ? "/brand/godinov-erp-lockup-dark-crop.svg"
          : "/brand/godinov-erp-lockup-light-crop.svg"
      }
      alt="Godinov ERP"
      width={915}
      height={185}
      priority={priority}
      className={cn("h-9 w-auto object-contain", className)}
    />
  );
}
