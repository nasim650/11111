// Do not trust browser callback totals. Match the processor's authenticated
// validation response against the order, in the currency originally requested.
export function matchesPaymentValidation(
  validation: Record<string, unknown> | null,
  expected: { transactionId: string; orderId: string; amount: number; validationId: string }
): boolean {
  if (!validation) return false
  const status = typeof validation.status === 'string' ? validation.status.toUpperCase() : ''
  const originalAmount = validation.currency_amount
  const amount = typeof originalAmount === 'number' || typeof originalAmount === 'string' && originalAmount.trim() !== '' ? Number(originalAmount) : NaN
  return (status === 'VALID' || status === 'VALIDATED')
    && validation.tran_id === expected.transactionId
    && validation.val_id === expected.validationId
    && validation.value_a === expected.orderId
    && String(validation.currency_type).toUpperCase() === 'BDT'
    && Number.isFinite(amount) && amount > 0
    && Math.round(amount * 100) === Math.round(expected.amount * 100)
    && String(validation.risk_level) === '0'
}
export function safeGatewayUrl(value: unknown, baseUrl: string): value is string {
  try {
    if (typeof value !== 'string') return false
    const url = new URL(value), expected = new URL(baseUrl)
    return url.protocol === 'https:' && url.origin === expected.origin && !url.username && !url.password
  } catch { return false }
}
