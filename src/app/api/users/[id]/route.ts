import { NextRequest, NextResponse } from 'next/server'
import { normalizeEmail, normalizePhone, isValidEmail, isValidBangladeshPhone, validateStrongPassword, cleanText } from '@/lib/validation'
import { db } from '@/lib/db'
import { getUserRoleFromRequest, getUserIdFromRequest } from '@/lib/request-user'
import { isAdmin } from '@/lib/utils'
import { verifyPassword, hashPassword } from '@/lib/auth'
import { createAuditLog } from '@/lib/audit'
import { rateLimitOrResponse } from '@/lib/security'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const role = await getUserRoleFromRequest(request)
    const requestUserId = await getUserIdFromRequest(request)

    // Allow users to view their own profile, admins to view any profile
    if (!isAdmin(role) && requestUserId !== id) {
      return NextResponse.json(
        { success: false, error: 'Forbidden' },
        { status: 403 }
      )
    }

    const user = await db.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        isVerified: true,
        avatar: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        addresses: true,
        _count: { select: { orders: true, reviews: true, wishlistItems: true, cartItems: true } },
      },
    })

    if (!user) {
      return NextResponse.json(
        { success: false, error: 'User not found' },
        { status: 404 }
      )
    }

    // Get order statistics
    const orderStats = await db.order.aggregate({
      where: { userId: id },
      _sum: { totalAmount: true },
      _count: true,
    })

    const totalSpent = orderStats._sum.totalAmount ?? 0
    const orderCount = orderStats._count

    // Get recent orders (last 5)
    const recentOrders = await db.order.findMany({
      where: { userId: id },
      select: {
        id: true,
        orderNumber: true,
        totalAmount: true,
        orderStatus: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    })

    return NextResponse.json({
      success: true,
      data: {
        ...user,
        stats: {
          orderCount,
          totalSpent: Math.round(totalSpent * 100) / 100,
          wishlistCount: user._count.wishlistItems,
          cartCount: user._count.cartItems,
          reviewCount: user._count.reviews,
        },
        recentOrders,
      },
    })
  } catch (error) {
    console.error('Get user error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const role = await getUserRoleFromRequest(request)
    const requestUserId = await getUserIdFromRequest(request)

    // Allow users to update their own profile, admins to update any profile
    if (!isAdmin(role) && requestUserId !== id) {
      return NextResponse.json(
        { success: false, error: 'Forbidden' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const {
      name, email, phone, role: newRole, isVerified, isActive,
      avatar, currentPassword, newPassword,
    } = body

    const target = await db.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, phone: true, role: true, password: true, isActive: true },
    })
    if (!target) return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 })

    const self = requestUserId === id
    // Customer-management is not a staff provisioning or credential-reset endpoint.
    if (!self && (!isAdmin(role) || target.role !== 'customer')) {
      return NextResponse.json({ success: false, error: 'Forbidden: staff accounts require dedicated management' }, { status: 403 })
    }
    if (newRole !== undefined && newRole !== target.role) {
      return NextResponse.json({ success: false, error: 'Role changes require dedicated staff provisioning' }, { status: 403 })
    }
    if (isVerified !== undefined || (isActive !== undefined && (self || !isAdmin(role)))) {
      return NextResponse.json({ success: false, error: 'Forbidden account setting' }, { status: 403 })
    }

    const data: Record<string, unknown> = {}
    if (name !== undefined) {
      const safeName = cleanText(name, 100)
      if (!safeName) return NextResponse.json({ success: false, error: 'Invalid name' }, { status: 400 })
      data.name = safeName
    }
    const nextEmail = email === undefined ? target.email : normalizeEmail(email)
    const nextPhone = phone === undefined ? target.phone : normalizePhone(phone)
    if ((email !== undefined && email !== null && typeof email !== 'string') ||
        (phone !== undefined && phone !== null && typeof phone !== 'string') ||
        (!nextEmail && !nextPhone) || (nextEmail && !isValidEmail(nextEmail)) || (nextPhone && !isValidBangladeshPhone(nextPhone))) {
      return NextResponse.json({ success: false, error: 'Check your email and mobile number' }, { status: 400 })
    }
    const identityChange = nextEmail !== normalizeEmail(target.email) || nextPhone !== normalizePhone(target.phone)
    const changingPassword = newPassword !== undefined
    if (identityChange || changingPassword) {
      if (!self) return NextResponse.json({ success: false, error: 'Identity and password changes must be performed by the account owner' }, { status: 403 })
      const denied = await rateLimitOrResponse(request, 'profile-reauth', 5, 15 * 60_000)
      if (denied) return denied
      if (typeof currentPassword !== 'string' || !target.password || !(await verifyPassword(currentPassword, target.password))) {
        return NextResponse.json({ success: false, error: 'Current password is required and must be correct' }, { status: 403 })
      }
      data.sessionVersion = { increment: 1 }
    }
    if (email !== undefined) data.email = nextEmail
    if (phone !== undefined) {
      data.phone = nextPhone
      if (nextPhone !== normalizePhone(target.phone)) data.isVerified = false
    }
    if (avatar !== undefined) {
      if (avatar !== null && (typeof avatar !== 'string' || avatar.length > 2048 ||
          !(avatar.startsWith('https://') || (avatar.startsWith('/') && !avatar.startsWith('//'))))) {
        return NextResponse.json({ success: false, error: 'Invalid avatar' }, { status: 400 })
      }
      data.avatar = avatar
    }
    if (!self && isActive !== undefined) {
      if (typeof isActive !== 'boolean') return NextResponse.json({ success: false, error: 'Invalid account status' }, { status: 400 })
      if (isActive !== target.isActive) data.sessionVersion = { increment: 1 }
      data.isActive = isActive
    }
    if (changingPassword) {
      const passwordError = validateStrongPassword(newPassword)
      if (passwordError) return NextResponse.json({ success: false, error: passwordError }, { status: 400 })
      data.password = await hashPassword(newPassword)
    }

    const user = await db.user.update({
      where: { id, ...((identityChange || changingPassword) ? { password: target.password } : {}), ...(!self ? { role: 'customer' } : {}) },
      data,
      select: {
        id: true, name: true, email: true, phone: true,
        role: true, isVerified: true, avatar: true, isActive: true,
        updatedAt: true,
      },
    })

    // Audit log for admin actions
    if (isAdmin(role) && requestUserId !== id) {
      await createAuditLog({
        adminId: requestUserId ?? undefined,
        action: 'update',
        module: 'users',
        referenceId: id,
        newData: user,
      })
    }

    return NextResponse.json({ success: true, data: user })
  } catch (error) {
    console.error('Update user error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const role = await getUserRoleFromRequest(request)
    if (role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403 }
      )
    }

    const { id } = await params
    const target = await db.user.findUnique({ where: { id }, select: { role: true } })
    if (!target || target.role !== 'customer') return NextResponse.json({ success: false, error: 'Only customer accounts may be removed here' }, { status: 403 })
    await db.user.delete({ where: { id, role: 'customer' } })

    return NextResponse.json({ success: true, data: null })
  } catch (error) {
    console.error('Delete user error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
