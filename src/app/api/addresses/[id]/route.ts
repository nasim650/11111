import { NextRequest, NextResponse } from 'next/server'
import { addressRecord } from '@/lib/checkout-address'
import { validationError } from '@/lib/validation'
import { db } from '@/lib/db'
import { getUserFromRequest } from '@/lib/request-user'

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authUser = await getUserFromRequest(request)
    if (!authUser) {
      return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 })
    }

    const { id } = await params
    const body = await request.json()
    const existing = await db.address.findUnique({ where: { id } })
    if (
      !existing ||
      (authUser.role !== 'admin' && authUser.role !== 'manager' && existing.userId !== authUser.userId)
    ) {
      return NextResponse.json({ success: false, error: 'Address not found' }, { status: 404 })
    }
    const edits = Object.keys(body).some((key) => !['isDefault', 'userId'].includes(key))
    const parsed = edits ? addressRecord(body) : null
    if (parsed && !parsed.ok) return NextResponse.json(validationError(parsed.errors), { status: 400 })
    const isDefault = typeof body.isDefault === 'boolean' ? body.isDefault : existing.isDefault
    const addr = await db.$transaction(async (tx) => {
      if (isDefault)
        await tx.address.updateMany({
          where: { userId: existing.userId, isDefault: true },
          data: { isDefault: false },
        })
      return tx.address.update({ where: { id }, data: { ...parsed?.data, isDefault } })
    })

    return NextResponse.json({ success: true, data: addr })
  } catch (error) {
    console.error('Update address error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authUser = await getUserFromRequest(request)
    if (!authUser) {
      return NextResponse.json({ success: false, error: 'Authentication required' }, { status: 401 })
    }

    const { id } = await params

    // Ownership check: non-admin users can only delete their own addresses
    if (authUser.role !== 'admin' && authUser.role !== 'manager') {
      const existingAddr = await db.address.findUnique({ where: { id }, select: { userId: true } })
      if (!existingAddr || existingAddr.userId !== authUser.userId) {
        return NextResponse.json(
          { success: false, error: 'Forbidden: you can only delete your own addresses' },
          { status: 403 },
        )
      }
    }

    await db.address.delete({ where: { id } })

    return NextResponse.json({ success: true, data: null })
  } catch (error) {
    console.error('Delete address error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
