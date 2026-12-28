import type { Prisma } from '@prisma/client'

// Claim the guest rows exactly once. A repeated login cannot merge them twice.
export async function mergeCart(tx: Prisma.TransactionClient, userId: string, session: unknown) {
  if (typeof session !== 'string' || !/^session_[a-z0-9_-]{10,100}$/i.test(session)) return
  const rows = await tx.cartItem.findMany({ where: { sessionId: session, userId: null } })
  for (const row of rows) {
    const claim = await tx.cartItem.updateMany({
      where: { id: row.id, userId: null, sessionId: session },
      data: { userId, sessionId: null },
    })
    if (!claim.count) continue
    const other = await tx.cartItem.findFirst({
      where: { userId, productId: row.productId, id: { not: row.id } },
    })
    if (other) {
      await tx.cartItem.update({ where: { id: other.id }, data: { quantity: { increment: row.quantity } } })
      await tx.cartItem.delete({ where: { id: row.id } })
    }
  }
}
