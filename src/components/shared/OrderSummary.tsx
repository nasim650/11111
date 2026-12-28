'use client'
import { Minus, Plus, Tag, Truck } from 'lucide-react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAppStore, type CartItem } from '@/lib/store'
import { calculateShipping, shippingWeightKg, defaultShippingSettings } from '@/lib/shipping'
import { useLanguage, submitJSON } from './PurchaseUI'

type Line = Pick<CartItem, 'productName' | 'quantity' | 'price' | 'unit'> & {
  id: string
  image?: string | null
  discountPrice?: number | null
  stock?: number
}

export function Items({
  items,
  change,
  compact = false,
}: {
  items: Line[]
  change?: (n: number) => void
  compact?: boolean
}) {
  const { t, product, num, money, unit } = useLanguage()
  return (
    <div className={'kk-items ' + (compact ? 'kk-compact' : '')}>
      {items.map((i) => (
        <div className="kk-item" key={i.id}>
          <img src={i.image || '/placeholder.png'} alt="" width={57} height={57} />
          <div>
            <strong>{product(i.productName)}</strong>
            <p className="kk-muted">
              {unit(i.unit)} · {change ? money(i.discountPrice ?? i.price) : '× ' + num(i.quantity)}
            </p>
          </div>
          {change ? (
            <span className="kk-qty">
              <button
                type="button"
                aria-label={t('Decrease quantity', 'পরিমাণ কমান')}
                onClick={() => change(i.quantity - 1)}
                disabled={i.quantity <= 1}
              >
                <Minus size={16} />
              </button>
              {num(i.quantity)}
              <button
                type="button"
                aria-label={t('Increase quantity', 'পরিমাণ বাড়ান')}
                onClick={() => change(i.quantity + 1)}
                disabled={i.quantity >= Math.min(i.stock ?? 999, 999)}
              >
                <Plus size={16} />
              </button>
            </span>
          ) : (
            <strong>{money((i.discountPrice ?? i.price) * i.quantity)}</strong>
          )}
        </div>
      ))}
    </div>
  )
}
export function usePricing(items: CartItem[], direct = false) {
  const site = useAppStore((s) => s.siteConfig)
  const shared = useAppStore((s) => s.coupon)
  const setShared = useAppStore((s) => s.setCoupon)
  const [local, setLocal] = useState('')
  const code = direct ? local : shared
  const setCode = direct ? setLocal : setShared
  const subtotal = items.reduce((sum, item) => sum + (item.discountPrice ?? item.price) * item.quantity, 0)
  const delivery = calculateShipping(items, subtotal, site)
  const weightKg = shippingWeightKg(items)
  const freeShippingThreshold = site?.freeShippingThreshold ?? defaultShippingSettings.freeShippingThreshold
  const check = useQuery({
    queryKey: ['purchase-coupon', code, subtotal],
    queryFn: () => submitJSON('/api/coupons/validate', { code, totalAmount: subtotal }),
    enabled: !!code && subtotal > 0,
    retry: false,
    staleTime: 0,
  })
  const discount = code && !check.error ? Number(check.data?.discount || 0) : 0
  return {
    subtotal,
    delivery,
    weightKg,
    freeShippingThreshold,
    discount,
    total: subtotal + delivery - discount,
    code,
    setCode,
    checking: check.isFetching,
    invalid: !!code && !!check.error,
    retry: check.refetch,
  }
}
export function Coupon({ price }: { price: ReturnType<typeof usePricing> }) {
  const { t, money } = useLanguage()
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState(false)
  return (
    <div>
      {price.code ? (
        <div className="kk-between">
          <span role="status" className={price.invalid ? 'kk-alert' : 'kk-muted'}>
            {price.code} ·{' '}
            {price.checking
              ? t('Checking…', 'যাচাই হচ্ছে…')
              : price.invalid
                ? t('Coupon not valid', 'কুপন প্রযোজ্য নয়')
                : t('Saved ', 'ছাড় ') + money(price.discount)}
          </span>
          <button
            type="button"
            className="kk-link"
            onClick={() => {
              price.setCode('')
              setDraft('')
              setOpen(false)
            }}
          >
            {t('Remove', 'বাদ দিন')}
          </button>
        </div>
      ) : (
        <>
          <button className="kk-link" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Tag size={16} />
            {t('Have a coupon?', 'কুপন আছে?')}
          </button>
          {open && (
            <div className="kk-line">
              <input
                className="kk-box"
                aria-label={t('Coupon code', 'কুপন কোড')}
                value={draft}
                placeholder={t('Coupon code', 'কুপন কোড')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    price.setCode(draft.trim())
                  }
                }}
                onChange={(e) => setDraft(e.target.value.toUpperCase())}
              />
              <button
                type="button"
                className="kk-link"
                onClick={() => price.setCode(draft.trim())}
                disabled={!draft.trim()}
              >
                {t('Apply', 'প্রয়োগ')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
export function Totals({
  subtotal,
  delivery,
  discount,
  total,
}: {
  subtotal: number
  delivery: number
  discount: number
  total: number
}) {
  const { t, money } = useLanguage()
  return (
    <div className="kk-stack">
      <div className="kk-between">
        <span>{t('Subtotal', 'পণ্যের দাম')}</span>
        <strong>{money(subtotal)}</strong>
      </div>
      {discount > 0 && (
        <div className="kk-between">
          <span>{t('Discount', 'ছাড়')}</span>
          <strong>−{money(discount)}</strong>
        </div>
      )}
      <div className="kk-between">
        <span>{t('Delivery', 'ডেলিভারি')}</span>
        <strong>{delivery === 0 ? t('Free', 'ফ্রি') : money(delivery)}</strong>
      </div>
      <div className="kk-sep" />
      <div className="kk-between kk-total" aria-live="polite">
        <span>{t('Total', 'সর্বমোট')}</span>
        <strong>{money(total)}</strong>
      </div>
    </div>
  )
}
export function Estimate() {
  const { t } = useLanguage()
  return (
    <div className="kk-hint">
      <Truck size={20} />
      {t('Estimated delivery in 3–5 business days', 'সম্ভাব্য ডেলিভারি ৩–৫ কর্মদিবসের মধ্যে')}
    </div>
  )
}
