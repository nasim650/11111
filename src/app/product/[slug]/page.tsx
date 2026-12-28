import { redirect } from 'next/navigation'
import { productUrl } from '@/lib/product-url'
export default async function LegacyProductPage({ params }: { params: Promise<{ slug: string }> }) {
  redirect(productUrl({ slug: (await params).slug }))
}
