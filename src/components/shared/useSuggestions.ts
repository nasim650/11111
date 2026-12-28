'use client'

import { useQuery } from '@tanstack/react-query'
import { extractItems } from '@/lib/api'
import type { CartItem } from '@/lib/store'

export type SuggestedProduct = {
  id: string
  name: string
  price: number
  discountPrice?: number | null
  stock: number
  unit: string
  image: string
  images?: { url: string }[]
}

export function useSuggestions(cart: CartItem[], enabled: boolean) {
  const { data = [] } = useQuery({
    queryKey: ['cart-suggestions'],
    enabled,
    staleTime: 5 * 60 * 1000,
    queryFn: async ({ signal }) => {
      const res = await fetch('/api/products?limit=8&status=active', { signal })
      if (!res.ok) throw new Error('Products unavailable')
      return extractItems<SuggestedProduct>(await res.json())
    },
  })
  return data
    .filter((p) => p.stock > 0 && !cart.some((i) => i.productId === p.id))
    .slice(0, 3)
    .map((p) => ({ ...p, image: p.images?.[0]?.url || p.image || '/placeholder.png' }))
}
