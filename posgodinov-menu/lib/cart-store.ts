'use client'

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type CartItem = {
  key: string
  productId?: string
  packageId?: string
  name: string
  price: number
  imageUrl?: string | null
  quantity: number
  notes: string
}

type CartState = {
  carts: Record<string, CartItem[]>
  addItem: (scopeKey: string, item: Omit<CartItem, 'quantity' | 'notes'>) => void
  decrementItem: (scopeKey: string, itemKey: string) => void
  setItemNotes: (scopeKey: string, itemKey: string, notes: string) => void
  clearCart: (scopeKey: string) => void
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      carts: {},
      addItem: (scopeKey, item) =>
        set((state) => {
          const list = state.carts[scopeKey] ?? []
          const idx = list.findIndex((x) => x.key === item.key)
          const nextList =
            idx >= 0
              ? list.map((x, i) => (i === idx ? { ...x, quantity: x.quantity + 1 } : x))
              : [...list, { ...item, quantity: 1, notes: '' }]
          return { carts: { ...state.carts, [scopeKey]: nextList } }
        }),
      decrementItem: (scopeKey, itemKey) =>
        set((state) => {
          const list = state.carts[scopeKey] ?? []
          const nextList = list
            .map((x) => (x.key === itemKey ? { ...x, quantity: x.quantity - 1 } : x))
            .filter((x) => x.quantity > 0)
          return { carts: { ...state.carts, [scopeKey]: nextList } }
        }),
      setItemNotes: (scopeKey, itemKey, notes) =>
        set((state) => {
          const list = state.carts[scopeKey] ?? []
          return {
            carts: {
              ...state.carts,
              [scopeKey]: list.map((x) => (x.key === itemKey ? { ...x, notes } : x)),
            },
          }
        }),
      clearCart: (scopeKey) =>
        set((state) => {
          const next = { ...state.carts }
          delete next[scopeKey]
          return { carts: next }
        }),
    }),
    {
      name: 'godinov-menu-cart',
    },
  ),
)
