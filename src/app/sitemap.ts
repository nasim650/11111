import { MetadataRoute } from 'next'

import { db } from '@/lib/db'
import { productUrl } from '@/lib/product-url'

export const dynamic = 'force-dynamic'
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    'https://khatikhadyo.com'
  ).replace(/\/$/, '')

  const products = await db.product.findMany({ where: { status: 'active' }, select: { slug: true, updatedAt: true } })
  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0,
    },
    ...products.filter((product) => Boolean(product.slug)).map((product) => ({
      url: baseUrl + productUrl(product), lastModified: product.updatedAt,
      changeFrequency: 'weekly' as const, priority: 0.8,
    })),
  ]
}
