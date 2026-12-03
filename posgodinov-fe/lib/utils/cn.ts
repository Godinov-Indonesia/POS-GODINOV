import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * Custom `tailwind-merge` agar token kustom `@theme` (`text-pos-*`, `shadow-*`)
 * tidak salah dikenali sebagai warna teks (yang sebelumnya menghapus `text-white`
 * pada `Button`, `FilterPillButton`, dan `Badge`).
 */
const customTwMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: ['pos-xs', 'pos-sm', 'pos-base', 'pos-md', 'pos-lg', 'pos-xl', 'pos-2xl'],
        },
      ],
      shadow: [{ shadow: ['card', 'raised', 'elevated', 'overlay'] }],
    },
  },
})

/** Penggabung className: `clsx` untuk kondisional, `customTwMerge` untuk konflik utility. */
export function cn(...inputs: ClassValue[]): string {
  return customTwMerge(clsx(inputs))
}
