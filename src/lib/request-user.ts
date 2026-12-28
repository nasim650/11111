/**
 * Get user (id + role) from JWT token in Authorization header
 * Looks up user from DB to get current role
 */
export async function getUserFromRequest(request: Request): Promise<{ userId: string; role: string } | null> {
  const authHeader = request.headers.get('Authorization')
  const cookieHeader = request.headers.get('cookie') || ''
  const cookieToken = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('auth_token='))
    ?.split('=')
    .slice(1)
    .join('=')
  const token = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7)
    : cookieToken
  if (!token) return null

  const { verifyToken } = await import('@/lib/auth')
  const payload = await verifyToken(token)
  if (!payload?.userId) return null

  // Look up user from DB to get current role
  const { db } = await import('@/lib/db')
  const user = await db.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, role: true, sessionVersion: true, isActive: true }
  })

  // Deactivated (banned) users fail authentication immediately — without
  // this check a ban only took effect after the 7-day JWT expired.
  if (!user || user.sessionVersion !== payload.sessionVersion || !user.isActive) return null
  return { userId: user.id, role: user.role }
}

/**
 * Get user ID from request - wrapper around getUserFromRequest
 */
export async function getUserIdFromRequest(request: Request): Promise<string | null> {
  const user = await getUserFromRequest(request)
  return user?.userId || null
}

/**
 * Get user role from request - wrapper around getUserFromRequest
 */
export async function getUserRoleFromRequest(request: Request): Promise<string | null> {
  const user = await getUserFromRequest(request)
  return user?.role || null
}
