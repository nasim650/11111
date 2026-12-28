import { NextRequest, NextResponse } from 'next/server'
import { verifyOtp, OtpDeliveryUnavailableError } from '@/lib/otp'
import { mergeCart } from '@/lib/merge-cart'
import { db } from '@/lib/db'
import { hashPassword, generateToken } from '@/lib/auth'
import { validateRegistration, validationError } from '@/lib/validation'
import { csrfGuard, rateLimitOrResponse } from '@/lib/security'

export async function POST(request: NextRequest) {
  try {
    const csrf = csrfGuard(request)
    if (csrf) return csrf
    const limited = await rateLimitOrResponse(request, 'register', 3, 60 * 1000)
    if (limited) return limited

    const body = await request.json()
    const parsed = validateRegistration(body)
    if (!parsed.ok) return NextResponse.json(validationError(parsed.errors), { status: 400 })
    const { name, email, phone, password } = parsed.data

    // Check if user already exists
    const conditions = [...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])]
    const existingUser = conditions.length > 0 ? await db.user.findFirst({ where: { OR: conditions } }) : null

    if (existingUser) {
      return NextResponse.json(
        { success: false, error: 'User already exists with this email/phone' },
        { status: 409 },
      )
    }

    if (!phone) return NextResponse.json({ success: false, error: 'Enter a mobile number' }, { status: 400 })
    const verified = await verifyOtp(phone, 'signup', body.code)
    if (!verified.ok) return NextResponse.json({ success: false, error: verified.error }, { status: 400 })
    const hashedPassword = await hashPassword(password)

    const user = await db.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: name || null,
          email: email || null,
          phone: phone || null,
          password: hashedPassword,
          role: 'customer',
          isVerified: true,
        },
      })

      await mergeCart(tx, created.id, body.sessionId)
      return created
    })
    const token = await generateToken(user.id, user.sessionVersion)

    const { password: _, ...userWithoutPassword } = user

    const response = NextResponse.json(
      {
        success: true,
        data: { user: userWithoutPassword },
      },
      { status: 201 },
    )
    response.cookies.set('auth_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    })
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  } catch (error) {
    if (error instanceof OtpDeliveryUnavailableError)
      return NextResponse.json({ success: false, error: error.message }, { status: 503 })
    return NextResponse.json(
      { success: false, error: 'Unable to create your account right now. Please try again later.' },
      { status: 500 },
    )
  }
}
