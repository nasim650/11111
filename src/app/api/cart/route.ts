import { NextRequest, NextResponse } from 'next/server'
import { shippingSettings, shippingConfigKeys, calculateShipping, shippingWeightKg } from '@/lib/shipping'
import { db } from '@/lib/db'
import { cartOwner } from '@/lib/cart-owner'
import { rateLimitOrResponse } from '@/lib/security'

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url)
    const userId = url.searchParams.get('userId')
    const sessionId = url.searchParams.get('sessionId')

    if (!userId && !sessionId) {
      return NextResponse.json(
        { success: false, error: 'userId or sessionId is required' },
        { status: 400 }
      )
    }

    const owner = await cartOwner(request, userId, sessionId)
    if (!owner.ok) return NextResponse.json({ success: false, error: owner.error }, { status: owner.status })
    const where = owner.where

    const cartItems = await db.cartItem.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            price: true,
            discountPrice: true,
            unit: true,
            stock: true,
            status: true,
            images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    // Calculate cart totals
    let subtotal = 0
    for (const item of cartItems) {
      const price = item.product.discountPrice ?? item.product.price
      subtotal += price * item.quantity
    }

    // Free-shipping threshold + delivery charge from the canonical
    // site-config keys (the same ones orders POST reads), so admin edits
    // propagate everywhere instead of being masked by hardcoded defaults.
    const configs = await db.siteConfig.findMany({
      where:{key:{in:shippingConfigKeys}},
    })
    const settings = shippingSettings(Object.fromEntries(configs.map(c=>[c.key,c.value])))
    const lines = cartItems.map(item => ({quantity: item.quantity, unit: item.product.unit}))
    const {freeShippingThreshold} = settings
    const shipping = calculateShipping(lines, subtotal, settings)
    const discount = 0 // Discount applied via coupon endpoint
    const total = subtotal + shipping - discount

    const totals = {
      subtotal: Math.round(subtotal * 100) / 100,
      shipping: Math.round(shipping * 100) / 100,
      discount: Math.round(discount * 100) / 100,
      total: Math.round(total * 100) / 100,
      freeShippingThreshold,
      weightKg: shippingWeightKg(lines),
      remainingForFreeShipping: Math.max(0, Math.round((freeShippingThreshold - subtotal) * 100) / 100),
    }

    return NextResponse.json({
      success: true,
      data: {
        items: cartItems,
        totals,
      },
    })
  } catch (error) {
    console.error('Get cart error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = await rateLimitOrResponse(request, 'cart-add', 60, 60_000)
    if (denied) return denied
    const body = await request.json()
    const { userId, sessionId, productId, quantity, unit } = body

    if (!productId || (!userId && !sessionId)) {
      return NextResponse.json(
        { success: false, error: 'productId and userId/sessionId are required' },
        { status: 400 }
      )
    }

    // Quantity must be an integer between 1 and 999 (mirrors checkout validation).
    const requestedQty = quantity === undefined || quantity === null ? 1 : quantity
    if (!Number.isInteger(requestedQty) || requestedQty < 1 || requestedQty > 999) {
      return NextResponse.json(
        { success: false, error: 'Quantity must be an integer between 1 and 999' },
        { status: 400 }
      )
    }
    if (unit !== undefined && unit !== null && (typeof unit !== 'string' || unit.length < 1 || unit.length > 32)) {
      return NextResponse.json({ success: false, error: 'Invalid unit' }, { status: 400 })
    }

    const owner = await cartOwner(request, userId, sessionId)
    if (!owner.ok) return NextResponse.json({ success: false, error: owner.error }, { status: owner.status })
    if (typeof productId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(productId)) return NextResponse.json({ success: false, error: 'Invalid product' }, { status: 400 })

    // Validate product exists and is in stock
    const product = await db.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        name: true,
        slug: true,
        price: true,
        discountPrice: true,
        unit: true,
        stock: true,
        status: true,
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
      },
    })

    if (!product) {
      return NextResponse.json(
        { success: false, error: 'Product not found' },
        { status: 404 }
      )
    }

    if (product.status !== 'active') {
      return NextResponse.json(
        { success: false, error: 'Product is not available' },
        { status: 400 }
      )
    }

    if (product.stock <= 0) {
      return NextResponse.json(
        { success: false, error: 'Product is out of stock' },
        { status: 400 }
      )
    }

    // Check if item already exists in cart
    const existing = await db.cartItem.findFirst({
      where: {
        productId,
        ...owner.where,
      },
    })

    if (existing) {
      const newQuantity = existing.quantity + requestedQty

      // Validate stock for new quantity
      if (newQuantity > product.stock) {
        return NextResponse.json(
          { success: false, error: `Only ${product.stock} items available in stock` },
          { status: 400 }
        )
      }

      const updated = await db.cartItem.update({
        where: { id: existing.id },
        data: { quantity: newQuantity },
        include: { product: { select: { id: true, name: true, price: true, discountPrice: true, stock: true, images: { orderBy: { sortOrder: 'asc' }, take: 1 } } } },
      })
      return NextResponse.json({ success: true, data: updated })
    }

    // Validate requested quantity against stock
    if (requestedQty > product.stock) {
      return NextResponse.json(
        { success: false, error: `Only ${product.stock} items available in stock` },
        { status: 400 }
      )
    }

    const cartItem = await db.cartItem.create({
      data: {
        userId: owner.where.userId,
        sessionId: owner.where.userId ? null : owner.where.sessionId,
        productId,
        quantity: requestedQty,
        unit: unit || product.unit || 'kg',
      },
      include: { product: { select: { id: true, name: true, price: true, discountPrice: true, stock: true, images: { orderBy: { sortOrder: 'asc' }, take: 1 } } } },
    })

    return NextResponse.json({ success: true, data: cartItem }, { status: 201 })
  } catch (error) {
    console.error('Add to cart error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
