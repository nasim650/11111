import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/request-user'
import { getPaginationParams, paginatedResponse, isAdmin } from '@/lib/utils'
import { rateLimitOrResponse } from '@/lib/security'
import { validateReview, validationError } from '@/lib/validation'

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const { page, limit, skip } = getPaginationParams(url)
    const productId = url.searchParams.get('productId')
    const userId = url.searchParams.get('userId')
    const isApproved = url.searchParams.get('isApproved')

    const where: Record<string, unknown> = {}
    if (productId) where.productId = productId
    const adminScope = url.searchParams.get('scope') === 'admin'
    if (adminScope || isApproved === 'false') {
      const user = await getUserFromRequest(request)
      if (!isAdmin(user?.role)) return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 })
      const status = url.searchParams.get('status')
      if (status === 'pending') { where.isActive = true; where.isApproved = false }
      if (status === 'approved') { where.isActive = true; where.isApproved = true }
      if (status === 'rejected') where.isActive = false
      if (userId) where.userId = userId
      if (!adminScope && isApproved === 'false') where.isApproved = false
    } else {
      where.isApproved = true
      where.isActive = true
    }

    const [reviews, total, grouped] = await Promise.all([
      db.review.findMany({
        where,
        include: { user: { select: { id: true, name: true, avatar: true } }, ...(adminScope ? { product: { select: { name: true } } } : {}) },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      db.review.count({ where }),
      adminScope ? db.review.groupBy({ by: ['isApproved', 'isActive'], _count: { _all: true } }) : Promise.resolve([]),
    ])

    return NextResponse.json({
      success: true,
      data: {
        ...paginatedResponse(adminScope || isApproved === 'false' ? reviews : reviews.map(review => ({
          id: review.id, productId: review.productId, rating: review.rating,
          comment: review.comment, isVerified: review.isVerified, createdAt: review.createdAt,
          user: { name: review.user.name, avatar: review.user.avatar },
        })), total, page, limit),
        ...(adminScope ? { statusCounts: grouped.reduce((counts, row) => {
          const status = !row.isActive ? 'rejected' : row.isApproved ? 'approved' : 'pending'
          counts[status] += row._count._all
          counts.all += row._count._all
          return counts
        }, { all: 0, pending: 0, approved: 0, rejected: 0 }) } : {}),
      },
    })
  } catch (error) {
    console.error('Get reviews error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const limited = await rateLimitOrResponse(request, 'reviews', 5, 60 * 1000)
    if (limited) return limited

    const body = await request.json()
    const validated = validateReview(body)
    if (!validated.ok) {
      return NextResponse.json(
        validationError(validated.errors),
        { status: 400 }
      )
    }
    const { userId, productId, rating, comment } = validated.data

    // Ownership check: verify the userId matches authenticated user
    const authUser = await getUserFromRequest(request)
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'Authentication required' },
        { status: 401 }
      )
    }
    if (authUser.role !== 'admin' && authUser.role !== 'manager' && authUser.userId !== userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: you can only submit reviews as yourself' },
        { status: 403 }
      )
    }

    // Check if user already reviewed this product
    const existingReview = await db.review.findFirst({
      where: { userId, productId },
    })
    if (existingReview) {
      return NextResponse.json(
        { error: 'You have already reviewed this product' },
        { status: 409 }
      )
    }

    const review = await db.review.create({
      data: {
        userId,
        productId,
        rating,
        comment,
      },
      include: { user: { select: { id: true, name: true, avatar: true } } },
    })

    // Check if user has purchased the product (verified purchaser)
    const hasPurchased = await db.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId,
          paymentStatus: 'paid',
        },
      },
    })

    await db.review.update({
      where: { id: review.id },
      data: { isVerified: !!hasPurchased },
    })

    // Return the updated review with isVerified
    const updatedReview = await db.review.findUnique({
      where: { id: review.id },
      include: { user: { select: { id: true, name: true, avatar: true } } },
    })

    return NextResponse.json({ success: true, data: updatedReview }, { status: 201 })
  } catch (error) {
    console.error('Create review error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
