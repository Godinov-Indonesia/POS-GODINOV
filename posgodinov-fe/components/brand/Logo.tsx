import Image from 'next/image'

import { cn } from '@/lib/utils/cn'

/**
 * Official Godinov POS Logo Kit (Hybrid A+B — Precision Frame G + Ecosystem Wordmark).
 *
 * - `wordmark`: lockup horizontal (`godinov [POS]`), dipakai di header, auth, dan onboarding.
 * - `icon`: Precision Frame G Cobalt (`512×512`), dipakai pada ruang sempit / collapsed rail.
 */
export function Logo({
  variant = 'wordmark',
  theme = 'light',
  className,
  priority,
}: {
  variant?: 'wordmark' | 'icon'
  theme?: 'light' | 'dark'
  className?: string
  priority?: boolean
}) {
  if (variant === 'icon') {
    return (
      <Image
        src="/brand/godinov-mark-cobalt.svg"
        alt="Godinov POS"
        width={512}
        height={512}
        priority={priority}
        className={cn('size-8 shrink-0 object-contain', className)}
      />
    )
  }

  return (
    <Image
      src={theme === 'dark' ? '/brand/godinov-pos-lockup-dark.svg' : '/brand/godinov-pos-lockup-light.svg'}
      alt="Godinov POS"
      width={1600}
      height={400}
      priority={priority}
      className={cn('h-9 w-auto object-contain', className)}
    />
  )
}
