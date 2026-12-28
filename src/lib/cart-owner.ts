import { getUserFromRequest } from '@/lib/request-user'

export function validGuestSession(value: unknown): value is string {
  return typeof value === 'string' && /^session_[a-z0-9_-]{10,100}$/i.test(value)
}
export function validCartUser(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
}
export async function cartOwner(request: Request, userId: unknown, sessionId: unknown) {
  if (userId != null && userId !== '') {
    if (!validCartUser(userId)) return { ok: false as const, status: 400, error: 'Invalid cart user' }
    const auth = await getUserFromRequest(request)
    if (!auth) return { ok: false as const, status: 401, error: 'Authentication required' }
    if (auth.userId !== userId) return { ok: false as const, status: 403, error: 'Forbidden' }
    return { ok: true as const, where: { userId } }
  }
  if (!validGuestSession(sessionId)) return { ok: false as const, status: 400, error: 'Valid guest cart session required' }
  return { ok: true as const, where: { userId: null, sessionId } }
}
