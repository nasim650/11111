import { db } from '@/lib/db'
import { notFound, redirect } from 'next/navigation'
import { productUrl } from '@/lib/product-url'

export const dynamic = 'force-dynamic'
export default async function ProductById({ params }: { params: Promise<{ id: string }> }) {
  const product = await db.product.findFirst({
    where: { id: (await params).id, status: 'active' },
    select: { slug: true },
  })
  if (!product?.slug) notFound()
  redirect(productUrl(product))
}
