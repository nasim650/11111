'use client'

import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, Clock, Copy, Printer, RefreshCw, Truck } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '@/lib/store'
import { addressLine } from '@/lib/checkout-address'
import { unpackSmartAddress } from '@/lib/bangladesh-address'
import { localAddress } from '../shared/SmartAddressForm'
import { PurchaseLayout, useLanguage } from '../shared/PurchaseUI'
import { Items, Totals } from '../shared/OrderSummary'

type Receipt = {
  id: string
  orderNumber: string
  orderStatus: string
  paymentMethod: string
  paymentStatus: string
  createdAt: string
  guestName: string
  guestPhone: string
  guestAddress: string
  orderNote?: string
  totalAmount: number
  discountAmount: number
  loyaltyDiscountAmount: number
  deliveryCharge: number
  items: { id: string; productName: string; quantity: number; unit: string; image?: string; price: number }[]
}
const labels: Record<string, [string, string]> = {
  pending: ['Awaiting confirmation', 'নিশ্চিতকরণের অপেক্ষায়'],
  confirmed: ['Confirmed', 'নিশ্চিত হয়েছে'],
  processing: ['Processing', 'প্রস্তুত হচ্ছে'],
  packed: ['Packed', 'প্যাক করা হয়েছে'],
  ready_to_ship: ['Ready to ship', 'পাঠানোর জন্য প্রস্তুত'],
  shipped: ['Shipped', 'পাঠানো হয়েছে'],
  out_for_delivery: ['Out for delivery', 'ডেলিভারির পথে'],
  delivered: ['Delivered', 'পৌঁছে গেছে'],
  cancelled: ['Cancelled', 'বাতিল হয়েছে'],
  returned: ['Returned', 'ফেরত এসেছে'],
}
export default function OrderConfirmationPage({ tracking = false }: { tracking?: boolean }) {
  const { t, bn } = useLanguage()
  const { pageParams, user, navigate } = useAppStore()
  const [input, setInput] = useState(String(pageParams.orderNumber || ''))
  const [id, setId] = useState(String(pageParams.orderId || pageParams.orderNumber || ''))
  const query = useQuery<Receipt>({
    queryKey: ['receipt', user?.id, id],
    enabled: !!id,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const response = await fetch('/api/orders/' + encodeURIComponent(id), { cache: 'no-store' })
      if (!response.ok) throw new Error('Order unavailable')
      return (await response.json()).data
    },
  })
  const order = query.data
  useEffect(() => {
    if (!order || order.paymentStatus !== 'paid') return
    const key = 'kk_payment_cart_' + order.id
    const raw = sessionStorage.getItem(key)
    if (!raw) return
    sessionStorage.removeItem(key)
    const ids: string[] = JSON.parse(raw)
    const state = useAppStore.getState()
    state.setCoupon('')
    for (const item of state.cartItems) if (ids.includes(item.id)) void state.removeFromCart(item.id)
  }, [order])
  const paid = order?.paymentStatus === 'paid'
  const cod = order?.paymentMethod === 'cod'
  const failed = order && !cod && ['failed', 'cancelled'].includes(order.paymentStatus)
  const status = order && labels[order.orderStatus]
  return (
    <PurchaseLayout back={() => navigate('home')} backLabel={t('Home', 'হোম')}>
      <main className="kk-receipt kk-stack">
        {tracking && (
          <form
            className="kk-card kk-stack kk-noprint"
            onSubmit={(e) => {
              e.preventDefault()
              const value = input.trim().toUpperCase()
              if (value === id) void query.refetch()
              else setId(value)
            }}
          >
            <h1>{t('Track your order', 'অর্ডার ট্র্যাক করুন')}</h1>
            <label className="kk-field">
              {t('Order number', 'অর্ডার নম্বর')}
              <input
                required
                className="kk-box"
                value={input}
                placeholder="KK-…"
                onChange={(e) => setInput(e.target.value)}
              />
            </label>
            <button className="kk-primary" disabled={query.isFetching}>
              {t('Check status', 'অবস্থা দেখুন')}
            </button>
          </form>
        )}
        {query.isLoading ? (
          <div className="kk-card">{t('Loading order…', 'অর্ডার লোড হচ্ছে…')}</div>
        ) : !order ? (
          (id || !tracking) && (
            <div className="kk-card kk-stack" role="alert">
              <h2>{t('Could not open this order', 'অর্ডারটি খোলা যায়নি')}</h2>
              <p>
                {t(
                  'Check the number. Sign in or use the browser you ordered from within 7 days.',
                  'নম্বরটি দেখে নিন। লগইন করুন বা অর্ডারের ৭ দিনের মধ্যে একই ব্রাউজার থেকে খুলুন।',
                )}
              </p>
              <button className="kk-secondary" onClick={() => query.refetch()}>
                {t('Try again', 'আবার চেষ্টা করুন')}
              </button>
            </div>
          )
        ) : (
          <section className="kk-card kk-stack">
            <div className="grid gap-3 justify-items-center text-center">
              <div className="rounded-full bg-emerald-50 p-4 text-emerald-800">
                {failed || (!paid && !cod) ? <Clock size={32} /> : <Check size={32} />}
              </div>
              <h1>
                {tracking
                  ? t('Order status', 'অর্ডারের অবস্থা')
                  : failed
                    ? t('Payment failed', 'পেমেন্ট ব্যর্থ হয়েছে')
                    : t('Order received', 'অর্ডার পেয়েছি')}
              </h1>
              <p className="kk-muted">
                {new Date(order.createdAt).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', {
                  dateStyle: 'medium',
                })}
              </p>
            </div>
            <div className="kk-hint kk-between">
              <div>
                <small>{t('Order number', 'অর্ডার নম্বর')}</small>
                <p>
                  <strong>{order.orderNumber}</strong>
                </p>
              </div>
              <button
                type="button"
                className="kk-link kk-noprint"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(order.orderNumber)
                    toast.success(t('Copied', 'কপি হয়েছে'))
                  } catch {
                    toast.info(order.orderNumber)
                  }
                }}
              >
                <Copy size={16} />
                {t('Copy', 'কপি করুন')}
              </button>
            </div>
            <div className="kk-line">
              <Truck size={20} />
              <strong>{status ? t(...status) : order.orderStatus}</strong>
            </div>
            {order.orderStatus === 'pending' && !failed && (
              <p className="kk-muted">
                {t(
                  'We’ll call to confirm the order. Estimated delivery in 3–5 business days.',
                  'অর্ডার নিশ্চিত করতে আমরা ফোন করব। সম্ভাব্য ডেলিভারি ৩–৫ কর্মদিবসের মধ্যে।',
                )}
              </p>
            )}
            <p>
              {order.guestName} · {order.guestPhone}
              <br />
              {localAddress(
                order.guestAddress?.includes('__BDMETA__')
                  ? addressLine(unpackSmartAddress(order.guestAddress))
                  : order.guestAddress || '',
                bn,
              )}
            </p>
            {order.orderNote && (
              <p className="kk-muted">
                {t('Note', 'নোট')} · {order.orderNote}
              </p>
            )}
            <div className="kk-sep" />
            <Items items={order.items} />
            <Totals
              subtotal={order.items.reduce((total, i) => total + i.price * i.quantity, 0)}
              delivery={order.deliveryCharge}
              discount={(order.discountAmount || 0) + (order.loyaltyDiscountAmount || 0)}
              total={order.totalAmount}
            />
            <strong>
              {paid
                ? t('Paid', 'পরিশোধিত')
                : failed
                  ? t('Payment not completed', 'পেমেন্ট সম্পন্ন হয়নি')
                  : cod
                    ? t('Cash on delivery', 'ক্যাশ অন ডেলিভারি')
                    : t('Awaiting payment', 'পেমেন্টের অপেক্ষায়')}
            </strong>
            <div className="kk-stack kk-noprint">
              <button
                className="kk-primary"
                disabled={query.isFetching}
                onClick={() =>
                  tracking ? query.refetch() : navigate('order-tracking', { orderNumber: order.orderNumber })
                }
              >
                <RefreshCw size={16} />
                {tracking ? t('Refresh status', 'আবার দেখুন') : t('Track order', 'অর্ডার ট্র্যাক করুন')}
              </button>
              <div className="kk-between">
                <button className="kk-link" onClick={() => window.print()}>
                  <Printer size={16} />
                  {t('Print receipt', 'রসিদ প্রিন্ট করুন')}
                </button>
                {user && (
                  <button className="kk-link" onClick={() => navigate('orders')}>
                    {t('My orders', 'আমার অর্ডার')}
                  </button>
                )}
                <button className="kk-link" onClick={() => navigate('products')}>
                  {t('Keep shopping', 'কেনাকাটা করুন')}
                </button>
              </div>
            </div>
          </section>
        )}
      </main>
    </PurchaseLayout>
  )
}
