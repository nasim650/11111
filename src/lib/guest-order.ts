import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

const week = 7 * 24 * 3600
type Owner = {
  id: string
  userId: string | null
  guestAccessTokenHash: string | null
  guestAccessExpiresAt: Date | null
}
const cookieName = (id: string) => 'kk_receipt_' + id
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
export function receiptSecret(value: unknown) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : randomBytes(32).toString('hex')
}
export function receiptFields(token: string) {
  return { guestAccessTokenHash: hash(token), guestAccessExpiresAt: new Date(Date.now() + week * 1000) }
}
function matches(order: Owner, secret?: string) {
  if (
    order.userId ||
    !secret ||
    !order.guestAccessTokenHash ||
    !order.guestAccessExpiresAt ||
    order.guestAccessExpiresAt.getTime() <= Date.now()
  )
    return false
  const stored = Buffer.from(order.guestAccessTokenHash, 'hex')
  return stored.length === 32 && timingSafeEqual(stored, Buffer.from(hash(secret), 'hex'))
}
export function ownsGuestOrder(request: NextRequest, order: Owner) {
  return matches(order, request.cookies.get(cookieName(order.id))?.value)
}
export function publicOrder<T extends Owner>({ guestAccessTokenHash, guestAccessExpiresAt, ...rest }: T) {
  if ('payment' in rest && rest.payment && typeof rest.payment === 'object') {
    const { gatewayResponse, ...payment } = rest.payment as Record<string, unknown>
    return { ...rest, payment }
  }
  return rest
}
export function orderResponse<T extends Owner>(
  request: NextRequest,
  order: T,
  userId: string | null,
  secret: string,
  repeated = false,
) {
  const issueCookie = matches(order, secret)
  if (
    repeated &&
    (order.userId ? userId !== order.userId : !issueCookie && !ownsGuestOrder(request, order))
  ) {
    return NextResponse.json({ success: false, error: 'Order request already used' }, { status: 409 })
  }
  const res = NextResponse.json(
    { success: true, data: publicOrder(order), deduplicated: repeated },
    { status: repeated ? 200 : 201 },
  )
  if (issueCookie)
    res.cookies.set(cookieName(order.id), secret, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: week,
    })
  return res
}
