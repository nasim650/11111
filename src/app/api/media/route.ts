import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { uploadFolder, validUploadSignature } from '@/lib/upload-validation'
import { getPaginationParams, paginatedResponse } from '@/lib/utils'
import { csrfGuard, rateLimitOrResponse, requireAdmin } from '@/lib/security'
import { writeFile, mkdir } from 'fs/promises'
import path from 'path'
import { isCloudinaryConfigured, uploadImageToCloudinary } from '@/lib/cloudinary'

// SVG intentionally excluded: SVGs execute script when opened directly and
// are served same-origin — a stored-XSS vector.
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'application/pdf']
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.mp4', '.pdf']
const MAX_SIZE = 10 * 1024 * 1024 // 10MB
const requiresPersistentStorage = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1'

function sanitizeFilename(name: string): string {
  const base = path.basename(name)
  return base.replace(/[^a-zA-Z0-9.\-_]/g, '_')
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request)
    if (!admin.ok) return admin.response
    const url = new URL(request.url)
    const { page, limit, skip } = getPaginationParams(url, 200)
    const folder = url.searchParams.get('folder')
    const type = url.searchParams.get('type')

    const where: Record<string, unknown> = {}
    if (folder) where.folder = folder
    if (type === 'document') where.type = { in: ['document', 'pdf'] }
    else if (type) where.type = type
    const search = url.searchParams.get('search')?.trim()
    if (search) where.name = { contains: search, mode: 'insensitive' }

    const [files, total] = await Promise.all([
      db.mediaFile.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      db.mediaFile.count({ where }),
    ])

    return NextResponse.json({
      success: true,
      data: paginatedResponse(files, total, page, limit),
    })
  } catch (error) {
    console.error('Get media error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const csrf = csrfGuard(request)
    if (csrf) return csrf
    const limited = await rateLimitOrResponse(request, 'media-upload', 20, 60 * 1000)
    if (limited) return limited
    const admin = await requireAdmin(request)
    if (!admin.ok) return admin.response

    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const folder = sanitizeFilename((formData.get('folder') as string) || 'general')
    const alt = (formData.get('alt') as string) || null

    if (!(file instanceof Blob)) {
      return NextResponse.json(
        { success: false, error: 'File is required' },
        { status: 400 }
      )
    }

    // Validate file size
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { success: false, error: 'File too large. Maximum 10MB.' },
        { status: 400 }
      )
    }

    // Validate file type
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { success: false, error: `File type ${file.type} is not allowed. Allowed types: ${ALLOWED_TYPES.join(', ')}` },
        { status: 400 }
      )
    }

    // Validate file extension
    const ext = path.extname(file.name).toLowerCase()
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return NextResponse.json(
        { success: false, error: `File extension ${ext} is not allowed.` },
        { status: 400 }
      )
    }

    if (!(await validUploadSignature(file))) return NextResponse.json({ success: false, error: 'Invalid file content' }, { status: 400 })
    if (requiresPersistentStorage && !isCloudinaryConfigured()) return NextResponse.json({ success: false, error: 'Persistent image storage unavailable' }, { status: 503 })
    const safeExt = ext || '.jpg'
    let url: string
    let size = file.size

    if (isCloudinaryConfigured()) {
      try {
        const uploaded = await uploadImageToCloudinary(file, folder)
        url = uploaded.url
        size = uploaded.bytes || file.size
      } catch (cloudinaryError) {
        console.error('Cloudinary media upload failed:', cloudinaryError)
        if (requiresPersistentStorage) {
          return NextResponse.json(
            {
              success: false,
              error: 'Cloudinary could not store the image. Verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in hosting settings, then redeploy.',
            },
            { status: 502 }
          )
        }
        const local = await uploadToLocal(file, folder, safeExt)
        url = local.url
        size = local.size
      }
    } else if (requiresPersistentStorage) {
      console.error('Media upload rejected: Cloudinary is not configured on Vercel')
      return NextResponse.json(
        {
          success: false,
          error: 'Image storage is not configured. Add all three CLOUDINARY_* variables to the hosting Production environment and redeploy.',
        },
        { status: 503 }
      )
    } else {
      const local = await uploadToLocal(file, folder, safeExt)
      url = local.url
      size = local.size
    }

    // Determine type
    let type = 'document'
    if (file.type.startsWith('image/')) type = 'image'
    else if (file.type.startsWith('video/')) type = 'video'
    else if (file.type === 'application/pdf') type = 'pdf'

    const mediaFile = await db.mediaFile.create({
      data: {
        name: sanitizeFilename(file.name),
        url,
        type,
        mimeType: file.type,
        size,
        folder,
        alt,
      },
    })

    return NextResponse.json({ success: true, data: mediaFile }, { status: 201 })
  } catch (error) {
    console.error('Upload media error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

async function uploadToLocal(file: File, folder: string, extension: string): Promise<{ url: string; size: number }> {
  const uploadDir = path.join(process.cwd(), 'public', 'uploads', folder)
  await mkdir(uploadDir, { recursive: true })

  const filename = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}${extension}`
  await writeFile(path.join(uploadDir, filename), Buffer.from(await file.arrayBuffer()))

  return { url: `/uploads/${folder}/${filename}`, size: file.size }
}
