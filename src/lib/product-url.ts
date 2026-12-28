// All published products have a stable, database-backed slug.
export function productUrl(product: { slug?: unknown; id?: unknown }): string {
  const slug = typeof product.slug === 'string' ? product.slug.trim() : ''
  if (slug) return '/products/' + encodeURIComponent(slug)
  const id = typeof product.id === 'string' ? product.id.trim() : ''
  return id ? '/products/by-id/' + encodeURIComponent(id) : '/'
}

// Product names may contain Bengali: preserve Unicode letters, marks and numbers.
export function productSlug(name: string): string {
  return name.normalize('NFC').toLowerCase().trim()
    .replace(/&/g, '-and-')
    .replace(new RegExp('[^\\p{L}\\p{M}\\p{N}]+', 'gu'), '-')
    .replace(/^-+|-+$/g, '')
}

// Interpret both the historic singular and new canonical product paths.
export function slugFromProductPath(path: string): string | undefined {
  const match = path.match(/^\/?products?\/([^/?#]+)\/?(?:[?#].*)?$/)
  if (!match) return undefined
  try { return decodeURIComponent(match[1]) } catch { return undefined }
}
