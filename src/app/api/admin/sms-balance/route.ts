import { NextRequest, NextResponse } from 'next/server'
import { getUserFromRequest } from '@/lib/request-user'
import { isAdmin } from '@/lib/utils'

const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: NextRequest) {
  try {
    const user = await getUserFromRequest(request)
    if (!user || !isAdmin(user.role)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401, headers })
    }
  } catch {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401, headers })
  }

  const key = process.env.CLOUDSMSBD_API_KEY?.trim()
  const endpoint = process.env.CLOUDSMSBD_BALANCE_URL?.trim()
  if (!key || !endpoint) {
    return NextResponse.json({ success: false, error: 'SMS balance is not configured' }, { status: 503, headers })
  }

  let stage = 'configuration'
  try {
    const url = new URL(endpoint)
    // Never send the configured credential to an unrelated host or SMS-send route.
    if (url.protocol !== 'https:' || url.hostname !== 'p1.cloudsmsbd.com' ||
        url.pathname !== '/api/balance' || url.username || url.password) {
      return NextResponse.json({ success: false, error: 'Invalid SMS balance configuration' }, { status: 503, headers })
    }
    url.search = ''
    url.searchParams.set('ApiKey', key)
    stage = 'provider connection'
    const response = await fetch(url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
      // Cloudflare's earlier compatibility date does not support redirect:error.
      // Manual mode never forwards the credential; reject redirect status below.
      redirect: 'manual',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) {
      return NextResponse.json({ success: false, error: 'SMS provider unavailable', diagnostic: `HTTP ${response.status}` }, { status: 502, headers })
    }
    stage = 'provider response'
    const payload = await response.json() as { ErrorCode?: unknown; balance?: unknown }
    const rawBalance = payload.balance
    const balance = typeof rawBalance === 'number' || (typeof rawBalance === 'string' && rawBalance.trim() !== '')
      ? Number(rawBalance) : NaN
    // The observed provider response for balance lookup is ErrorCode 11.
    if (String(payload.ErrorCode) !== '11' || !Number.isFinite(balance)) {
      const code = String(payload.ErrorCode ?? '')
      const diagnostic = /^\d{1,5}$/.test(code) ? 'Provider code ' + code : 'Invalid balance response'
      return NextResponse.json({ success: false, error: 'Balance unavailable', diagnostic }, { status: 502, headers })
    }
    return NextResponse.json({ success: true, data: { balance, checkedAt: new Date().toISOString() } }, { headers })
  } catch {
    // Don't expose provider responses, request URLs, or account credentials.
    return NextResponse.json({ success: false, error: 'Unable to retrieve SMS balance', diagnostic: stage }, { status: 502, headers })
  }
}
