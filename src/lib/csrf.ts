import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Pure, dependency-free CSRF origin check — safe to import from middleware
// (proxy.ts) where heavier modules (prisma, ioredis) must not be bundled.
//
// Behavior: when a browser sends an Origin header on an unsafe method, it
// must match the request host. Requests without an Origin header (curl,
// server-to-server webhooks) pass through — they cannot carry ambient
// cookie credentials from a victim's browser.
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function checkCsrfOrigin(request: NextRequest): NextResponse | null {
  if (!UNSAFE_METHODS.has(request.method)) return null

  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (request.headers.get('sec-fetch-site') === 'cross-site') {
    return NextResponse.json({ success: false, error: 'CSRF validation failed' }, { status: 403 })
  }
  if (!origin) {
    // Non-browser bearer/API clients are supported; ambient cookie credentials
    // require a browser same-origin signal (or same-origin Referer).
    const fetchSite = request.headers.get('sec-fetch-site')
    const referer = request.headers.get('referer')
    if (!request.headers.has('cookie') || fetchSite === 'same-origin') return null
    try { if (referer && new URL(referer).origin === request.nextUrl.origin) return null } catch {}
    return NextResponse.json({ success: false, error: 'CSRF validation failed' }, { status: 403 })
  }
  if (!host) return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 })

  try {
    const originUrl = new URL(origin)
    if (originUrl.host === host && originUrl.origin === request.nextUrl.origin) return null
  } catch {
    return NextResponse.json({ success: false, error: 'Invalid origin' }, { status: 403 })
  }

  return NextResponse.json({ success: false, error: 'CSRF validation failed' }, { status: 403 })
}
