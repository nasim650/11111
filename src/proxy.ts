import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { checkCsrfOrigin } from '@/lib/csrf'

// Next.js 16 renamed the `middleware` file convention to `proxy`.
export function proxy(request: NextRequest) {
  // Central CSRF guard for every unsafe /api request. This is the primary
  // browser-side defense now that auth rides on the httpOnly cookie.
  // SSLCommerz callbacks are exempt: they legitimately arrive cross-origin
  // and are protected by gateway signature verification instead
  // (see src/app/api/payments/sslcommerz/handler.ts). The initiate route
  // keeps its own route-level csrfGuard.
  const pathname = request.nextUrl.pathname
  if (pathname.startsWith('/api/')) {
    if (request.nextUrl.search.length > 4096) return NextResponse.json({ success: false, error: 'Query too large' }, { status: 414 })
    if (['POST','PUT','PATCH','DELETE'].includes(request.method)) {
      const length = Number(request.headers.get('content-length') || 0)
      const isUpload = pathname === '/api/uploads' || pathname === '/api/media'
      if (length > (isUpload ? 55 * 1024 * 1024 : 1024 * 1024)) {
        return NextResponse.json({ success: false, error: 'Request too large' }, { status: 413 })
      }
    }
  }
  if (pathname.startsWith('/api') && !pathname.startsWith('/api/payments/sslcommerz/')) {
    const csrfResponse = checkCsrfOrigin(request)
    if (csrfResponse) return csrfResponse
  }

  const response = NextResponse.next()
  if (pathname.startsWith('/api/')) response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('X-Frame-Options', process.env.NODE_ENV === 'production' ? 'DENY' : 'SAMEORIGIN')

  // Security headers
  // NOTE: X-Frame-Options and frame-ancestors are relaxed to allow the
  // Preview Panel (which uses an iframe) to embed the app during development.
  // In production, set X-Frame-Options to DENY and frame-ancestors to 'none'.
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-XSS-Protection', '0')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  // connect-src allows self + https (for Cloudinary images / payment gateways) + dev websocket
  // frame-ancestors 'self' allows the Preview Panel iframe to embed the page
  response.headers.set(
    'Content-Security-Policy',
    `default-src 'self'; script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'${process.env.NODE_ENV === 'production' ? '' : ' https: wss: ws:'}; object-src 'none'; base-uri 'self'; form-action 'self' https://sandbox.sslcommerz.com https://securepay.sslcommerz.com; frame-ancestors ${process.env.NODE_ENV === 'production' ? "'none'" : "'self'"};`
  )
  // HSTS only in production (requires HTTPS)
  if (request.nextUrl.protocol === 'https:') {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}
