import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { cartOwner } from '@/lib/cart-owner'
import { rateLimitOrResponse } from '@/lib/security'
import { shippingSettings, shippingConfigKeys, calculateShipping } from '@/lib/shipping'

export async function POST(request: NextRequest) {
  try {
    const denied = await rateLimitOrResponse(request, 'cart-coupon', 20, 60_000)
    if (denied) return denied
    const body = await request.json()
    const { userId, sessionId } = body

    if (!userId && !sessionId) {
      return NextResponse.json(
        { success: false, error: 'userId or sessionId is required' },
        { status: 400 }
      )
    }

    const owner = await cartOwner(request, userId, sessionId)
    if (!owner.ok) return NextResponse.json({ success: false, error: owner.error }, { status: owner.status })

    // Get cart items to recalculate totals without coupon
    const where = owner.where

    const cartItems = await db.cartItem.findMany({
      where,
      include: {
        product: {
          select: { price: true, discountPrice: true, unit: true },
        },
      },
    })

    // Recalculate subtotal and shipping without discount
    let subtotal = 0
    for (const item of cartItems) {
      const price = item.product.discountPrice ?? item.product.price
      subtotal += price * item.quantity
    }

    const configs = await db.siteConfig.findMany({ where: { key: { in: shippingConfigKeys } } })
    const settings = shippingSettings(Object.fromEntries(configs.map(c => [c.key, c.value])))
    const shipping = calculateShipping(cartItems.map(item => ({ quantity: item.quantity, unit: item.product.unit })), subtotal, settings)
    const total = Math.round((subtotal + shipping) * 100) / 100

    return NextResponse.json({
      success: true,
      data: {
        discountAmount: 0,
        subtotal: Math.round(subtotal * 100) / 100,
        shipping: Math.round(shipping * 100) / 100,
        total,
        couponRemoved: true,
      },
    })
  } catch (error) {
    console.error('Remove coupon error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
