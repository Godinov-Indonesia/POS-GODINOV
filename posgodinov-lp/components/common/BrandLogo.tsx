import Image from "next/image";

export interface BrandLogoProps {
  width: number;
  height: number;
  className?: string;
  priority?: boolean;
}

export function BrandLogo({ width, height, className, priority }: BrandLogoProps) {
  return (
    <>
      <Image
        src="/brand/godinov-pos-lockup-dark.svg"
        alt="Godinov POS"
        width={width}
        height={height}
        priority={priority}
        className={`hidden dark:block ${className ?? ""}`}
      />
      <Image
        src="/brand/godinov-pos-lockup-light.svg"
        alt="Godinov POS"
        width={width}
        height={height}
        priority={priority}
        className={`block dark:hidden ${className ?? ""}`}
      />
    </>
  );
}
