import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { db } from '@/lib/db'
import AppShell from '@/components/AppShell'
import { productUrl } from '@/lib/product-url'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string }> }

const findProduct = cache((slug: string) => db.product.findFirst({
  where: { slug, status: 'active' },
  select: { id: true, slug: true, name: true, shortDescription: true,
    metaTitle: true, metaDescription: true,
    images: { orderBy: { sortOrder: 'asc' }, select: { url: true }, take: 1 },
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
  return <AppShell initialProduct={{ id: product.id, slug: product.slug }} />
}
