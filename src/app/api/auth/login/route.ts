import { NextRequest, NextResponse } from 'next/server'
import { mergeCart } from '@/lib/merge-cart'
import { db } from '@/lib/db'
import { verifyPassword, generateToken } from '@/lib/auth'
import { validateLogin, validationError } from '@/lib/validation'
import { csrfGuard, rateLimitOrResponse } from '@/lib/security'
import { rateLimit } from '@/lib/rate-limit'
import { createHash } from 'node:crypto'

export async function POST(request: NextRequest) {
  try {
    const csrf = csrfGuard(request)
    if (csrf) return csrf
    const limited = await rateLimitOrResponse(request, 'login', 5, 60 * 1000)
    if (limited) return limited

    const body = await request.json()
    const parsed = validateLogin(body)
    if (!parsed.ok) return NextResponse.json(validationError(parsed.errors), { status: 400 })
    const { email, phone, password } = parsed.data
    const accountKey = createHash('sha256').update(email || phone || '').digest('hex')
    const accountLimit = await rateLimit('login-account:' + accountKey, 10, 15 * 60_000)
    if (!accountLimit.success) return NextResponse.json({ success: false, error: 'Too many sign-in attempts. Try again later.' }, { status: 429 })

    const conditions = [
      ...(email ? [{ email }] : []),
      ...(phone ? [{ phone }] : []),
    ]

    const user = conditions.length > 0
      ? await db.user.findFirst({
          where: {
            OR: conditions,
            isActive: true,
          },
        })
      : null

    if (!user || !user.password) {
      return NextResponse.json(
        { success: false, error: 'Invalid credentials' },
        { status: 401 }
      )
    }

    const isValid = await verifyPassword(password, user.password)
    if (!isValid) {
      return NextResponse.json(
        { success: false, error: 'Invalid credentials' },
        { status: 401 }
      )
    }

    if (user.role === 'customer' && body.sessionId) {
      await db.$transaction(tx => mergeCart(tx,user.id,body.sessionId))
    }
    const token = await generateToken(user.id, user.sessionVersion)

    const { password: _, ...userWithoutPassword } = user

    const response = NextResponse.json({
      success: true,
      data: { user: userWithoutPassword },
    })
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
    console.error('Login error:', error)
    return NextResponse.json(
      { success: false, error: 'Unable to sign you in right now. Please try again later.' },
      { status: 500 }
    )
  }
}
