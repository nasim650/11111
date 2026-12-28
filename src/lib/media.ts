import path from 'path'
import { unlink } from 'fs/promises'
import { db } from '@/lib/db'
import { deleteCloudinaryAsset, getCloudinaryPublicId } from '@/lib/cloudinary'

function getManagedUploadPath(url: string): string | null {
  const normalizedUrl = url.replace(/\\/g, '/')
  if (!normalizedUrl.startsWith('/uploads/')) return null

  const uploadsRoot = path.resolve(process.cwd(), 'public', 'uploads')
  const filePath = path.resolve(process.cwd(), 'public', normalizedUrl.slice(1))
  const relativePath = path.relative(uploadsRoot, filePath)

  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) return null
  return filePath
}

export async function isMediaInUse(url: string): Promise<boolean> {
  const checks = await Promise.all([
    db.productImage.count({ where: { url } }),
    db.productVideo.count({ where: { OR: [{ url }, { thumbnail: url }] } }),
    db.category.count({ where: { OR: [{ image: url }, { bannerImage: url }] } }),
    db.subcategory.count({ where: { image: url } }),
    db.banner.count({ where: { OR: [{ desktopImage: url }, { mobileImage: url }] } }),
    db.orderItem.count({ where: { image: url } }),
    db.siteConfig.count({ where: { value: url } }),
  ])
  return checks.some(Boolean)
}
export async function deleteManagedMedia(urls: Array<string | null | undefined>, explicit = false) {
  const candidates = [...new Set(urls.filter((url): url is string => Boolean(url)))]
  const uniqueUrls: string[] = []
  for (const url of candidates) {
    if (await isMediaInUse(url)) { if (explicit) throw new Error('Media is still referenced'); continue }
    if (!explicit && await db.mediaFile.count({ where: { url } })) continue
    uniqueUrls.push(url)
  }
  const managedUrls = uniqueUrls.filter((url) => getManagedUploadPath(url))
  const cloudinaryUrls = uniqueUrls
    .map((url) => ({ url, publicId: getCloudinaryPublicId(url) }))
    .filter((item): item is { url: string; publicId: string } => Boolean(item.publicId))

  await Promise.all(
    managedUrls.map(async (url) => {
      const filePath = getManagedUploadPath(url)
      if (!filePath) return

      try {
        await unlink(filePath)
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code
        if (code !== 'ENOENT') {
          if (explicit) throw error
          console.error('Failed to delete uploaded media', error)
        }
      }
    })
  )

  await Promise.all(
    cloudinaryUrls.map(async ({ url, publicId }) => {
      try {
        await deleteCloudinaryAsset(publicId)
      } catch (error) {
        if (explicit) throw error
        console.error('Failed to delete Cloudinary media', error)
      }
    })
  )

  const dbManagedUrls = [...managedUrls, ...cloudinaryUrls.map((item) => item.url)]
  if (dbManagedUrls.length > 0) {
    await db.mediaFile.deleteMany({ where: { url: { in: dbManagedUrls } } })
  }
}
