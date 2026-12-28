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

  try {
    const url = new URL(endpoint)
    // Never send the configured credential to an unrelated host or SMS-send route.
    if (url.protocol !== 'https:' || url.hostname !== 'p1.cloudsmsbd.com' ||
        url.pathname !== '/api/balance' || url.username || url.password) {
      return NextResponse.json({ success: false, error: 'Invalid SMS balance configuration' }, { status: 503, headers })
    }
    url.search = ''
    url.searchParams.set('ApiKey', key)
    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
      redirect: 'error',
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error('Provider unavailable')
    const payload = await response.json() as { ErrorCode?: unknown; balance?: unknown }
    const rawBalance = payload.balance
    const balance = typeof rawBalance === 'number' || (typeof rawBalance === 'string' && rawBalance.trim() !== '')
      ? Number(rawBalance) : NaN
    // The observed provider response for balance lookup is ErrorCode 11.
    if (String(payload.ErrorCode) !== '11' || !Number.isFinite(balance)) throw new Error('Balance unavailable')
    return NextResponse.json({ success: true, data: { balance, checkedAt: new Date().toISOString() } }, { headers })
  } catch {
    // Don't expose provider responses, request URLs, or account credentials.
    return NextResponse.json({ success: false, error: 'Unable to retrieve SMS balance' }, { status: 502, headers })
  }
}
