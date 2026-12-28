import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { createAuditLog } from '@/lib/audit'
import {
  getAppBaseUrl,
  getSSLCommerzConfig,
  isSuccessfulSSLCommerzStatus,
  parseSSLCommerzPayload,
  validateSSLCommerzTransaction,
  verifySSLCommerzSignature,
} from '@/lib/sslcommerz'
import { appendPaymentEventLog, recordPaymentEvent } from '@/lib/payment-sync'
import { matchesPaymentValidation } from '@/lib/payment-verification'

type CallbackKind = 'success' | 'fail' | 'cancel' | 'ipn'

function redirectFor(request: NextRequest, orderId: string, status: string) {
  const baseUrl = getAppBaseUrl(request)
  const url = new URL('/', baseUrl)
  url.searchParams.set('payment', status)
  url.searchParams.set('orderId', orderId)
  return NextResponse.redirect(url,303)
}

function statusFor(kind: CallbackKind, payloadStatus: string | undefined) {
  if (kind === 'fail') return 'FAILED'
  if (kind === 'cancel') return 'CANCELLED'
  return payloadStatus || 'PENDING'
}

export async function handleSSLCommerzCallback(request: NextRequest, kind: CallbackKind) {
  try {
    const config = await getSSLCommerzConfig()
    if (!config) {
      return NextResponse.json(
        { success: false, error: 'SSLCOMMERZ credentials are not configured' },
        { status: 503 }
      )
    }

    const payload = await parseSSLCommerzPayload(request)
    const orderId = payload.value_a
    const transactionId = payload.tran_id
    const valId = payload.val_id
    const reportedStatus = statusFor(kind, payload.status)

    if (!orderId || !transactionId) {
      return NextResponse.json(
        { success: false, error: 'Invalid payment callback payload' },
        { status: 400 }
      )
    }

    const signatureValid = verifySSLCommerzSignature(payload, config.storePassword)
    if (!signatureValid) return NextResponse.json({ success: false, error: 'Invalid signature' }, { status: 400 })

    const order = await db.order.findUnique({
      where: { id: orderId },
      include: { payment: true },
    })

    if (!order) {
      return NextResponse.json(
        { success: false, error: 'Order not found' },
        { status: 404 }
      )
    }

    if (order.paymentMethod !== 'online' || !order.payment || order.payment.transactionId !== transactionId) {
      return NextResponse.json({ success: false, error: 'Payment transaction does not match' }, { status: 409 })
    }

    const duplicate = await db.payment.findFirst({
      where: {
        transactionId,
        orderId: { not: orderId },
      },
    })
    if (duplicate) {
      return kind === 'ipn'
        ? NextResponse.json({ success: false, error: 'Duplicate transaction id' }, { status: 409 })
        : redirectFor(request, orderId, 'failed')
    }

    let validation: Record<string, unknown> | null = null
    if (valId) {
      validation = await validateSSLCommerzTransaction(valId, config)
    }

    const validationStatus = typeof validation?.status === 'string' ? validation.status : null
    if (kind === 'success' || kind === 'ipn') {
      const valid = !!valId && isSuccessfulSSLCommerzStatus(reportedStatus) && matchesPaymentValidation(validation, {
        transactionId, orderId, amount: order.totalAmount, validationId: valId,
      })
      if (!valid) {
        await appendPaymentEventLog({ orderId, event: `${kind}_verification_failed`, message: 'Processor validation did not match the expected order or was high risk' })
        return kind === 'ipn'
          ? NextResponse.json({ success: false, error: 'Payment verification failed' }, { status: 400 })
          : redirectFor(request, orderId, 'failed')
      }
    } else if (!['FAILED','CANCELLED','CANCELED','CANCEL'].includes(String(payload.status || '').toUpperCase())) {
      return NextResponse.json({ success: false, error: 'Invalid callback status' }, { status: 400 })
    }

    const finalStatus = kind === 'fail' ? 'FAILED' : kind === 'cancel' ? 'CANCELLED' : reportedStatus
    // The order total is authoritative: never trust a client-reported amount.
    const payment = await recordPaymentEvent({
      orderId,
      event: kind,
      status: finalStatus,
      transactionId,
      amount: order.totalAmount,
      payload,
      validation,
    })

    await createAuditLog({
      action: `payment_${kind}`,
      module: 'payments',
      referenceId: payment.id,
      newData: {
        orderId,
        transactionId,
        status: finalStatus,
        validationStatus,
        signatureValid,
      },
    })

    if (kind === 'ipn') {
      return NextResponse.json({ success: true, data: { orderId, transactionId, status: payment.status } })
    }

    return redirectFor(request, orderId, payment.status === 'paid' ? 'success' : payment.status)
  } catch (error) {
    console.error(`SSLCOMMERZ ${kind} callback error:`, error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
