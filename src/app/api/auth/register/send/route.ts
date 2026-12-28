import { NextRequest, NextResponse } from 'next/server'
import { issueOtp, parseOtpPhone, OtpCooldownError, OtpDeliveryUnavailableError } from '@/lib/otp'
import { csrfGuard, rateLimitOrResponse } from '@/lib/security'
import { db } from '@/lib/db'

export async function POST(request: NextRequest) {
  const denied = csrfGuard(request) || (await rateLimitOrResponse(request, 'signup-code', 4, 15 * 60 * 1000))
  if (denied) return denied
  try {
    const phone = parseOtpPhone((await request.json()).phone)
    if (!phone) return NextResponse.json({ error: 'Enter a valid mobile number' }, { status: 400 })
    if (await db.user.findUnique({ where: { phone }, select: { id: true } })) {
      return NextResponse.json({ error: 'User already exists with this email/phone' }, { status: 409 })
    }
    const result = await issueOtp(phone, 'signup')
    return NextResponse.json({ success: true, data: result })
  } catch (error) {
    if (error instanceof OtpCooldownError)
      return NextResponse.json(
        { error: error.message },
        { status: 429, headers: { 'Retry-After': String(error.retryAfter) } },
      )
    return NextResponse.json(
      { error: error instanceof OtpDeliveryUnavailableError ? error.message : 'Unable to send code' },
      { status: 503 },
    )
  }
}
