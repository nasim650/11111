import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { db } from '@/lib/db'
import AppShell from '@/components/AppShell'
import { productUrl } from '@/lib/product-url'
import type { ProductDetailInitialData } from '@/components/pages/ProductDetailPage'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string }> }

const findProduct = cache((slug: string) => db.product.findFirst({
  where: { slug, status: 'active' },
  select: {
    id: true, slug: true, name: true, shortDescription: true, description: true,
    price: true, discountPrice: true, unit: true, stock: true, origin: true,
    qualityNote: true, ingredients: true, storageInstruction: true, deliveryNote: true,
    specifications: true, tags: true, metaTitle: true, metaDescription: true,
    status: true, isFeatured: true, isBestSeller: true, isNewArrival: true,
    images: { orderBy: { sortOrder: 'asc' }, select: { id: true, url: true, alt: true } },
    videos: { select: { id: true, url: true, title: true, thumbnail: true } },
    category: { select: { id: true, name: true, slug: true } },
    subcategory: { select: { id: true, name: true, slug: true } },
    reviews: { where: { isApproved: true, isActive: true }, orderBy: { createdAt: 'desc' }, take: 10,
      select: { id: true, rating: true, comment: true, createdAt: true, user: { select: { name: true } } } },
  },
}))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await findProduct((await params).slug)
  if (!product) return { title: 'Product not found', robots: { index: false, follow: false } }
  const title = product.metaTitle || product.name + ' | Khati Khadyo'
  const description = product.metaDescription || product.shortDescription || product.name
  const canonical = productUrl(product)
  const image = product.images[0]?.url
  return {
    title, description, alternates: { canonical },
    openGraph: { title, description, url: canonical, type: 'website', ...(image ? { images: [image] } : {}) },
    twitter: { card: 'summary_large_image', title, description, ...(image ? { images: [image] } : {}) },
  }
}

export default async function ProductPage({ params }: Props) {
  const product = await findProduct((await params).slug)
  if (!product) notFound()
  const data = JSON.parse(JSON.stringify({ product, reviews: product.reviews })) as ProductDetailInitialData
  return <AppShell initialProduct={{ id: product.id, slug: product.slug }} productData={data} />
}
