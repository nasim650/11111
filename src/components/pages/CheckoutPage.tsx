'use client'

import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Banknote, CreditCard, Home, MapPin, Plus, ShoppingBag, X } from 'lucide-react'
import { useAppStore, type CartItem, type PageName } from '@/lib/store'
import { cleanText } from '@/lib/validation'
import { unpackSmartAddress } from '@/lib/bangladesh-address'
import { addressLine, addressPayload } from '@/lib/checkout-address'
import {
  AddressFields,
  cleanAddress,
  initialAddress,
  localAddress,
  validAddress,
} from '../shared/SmartAddressForm'
import { LanguageButton, messageFor, PurchaseLayout, submitJSON, useLanguage } from '../shared/PurchaseUI'
import { Coupon, Estimate, Items, Totals, usePricing } from '../shared/OrderSummary'
import PurchasePolicy from '../shared/PurchasePolicy'

type Saved = {
  id: string
  name: string
  phone: string
  address: string
  city: string
  district: string
  isDefault: boolean
}
function randomId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  )
}

export default function CheckoutPage() {
  const { t, bn, money, language } = useLanguage()
  const {
    cartItems,
    navigate,
    pageParams,
    user,
    isAuthenticated,
    siteConfig,
    clearCart,
    setCoupon,
    loadCart,
    loadSiteConfig,
  } = useAppStore()
  const account = isAuthenticated ? user : null
  const [direct, setDirect] = useState(pageParams.direct as CartItem | undefined)
  const [qty, setQty] = useState(direct?.quantity ?? 1)
  const items = direct ? [{ ...direct, quantity: qty }] : cartItems
  const price = usePricing(items, !!direct)
  const [selected, setSelected] = useState('')
  const [newAddress, setNewAddress] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [form, change] = useState(() =>
    initialAddress({ name: account?.name || '', phone: account?.phone || '' }),
  )
  const [save, setSave] = useState(false)
  const [note, setNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [online, setOnline] = useState(false)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const attempt = useRef<{ id: string; key: string } | null>(null)
  const [pendingPayment, setPendingPayment] = useState('')
  const savedCopy = useRef<{ key: string; id: string } | null>(null)
  const addresses = useQuery<Saved[]>({
    queryKey: ['checkout-addresses', account?.id],
    enabled: !!account,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
    queryFn: async () => {
      const res = await fetch('/api/addresses', { cache: 'no-store' })
      if (!res.ok) throw new Error('Address book unavailable')
      return (await res.json()).data
    },
  })
  const book = account ? addresses.data || [] : []
  const saved = newAddress
    ? null
    : book.find((a) => a.id === selected) || book.find((a) => a.isDefault) || book[0]
  const smart = saved ? unpackSmartAddress(saved) : null
  const quick = !!saved && !expanded
  const loading = !!account && addresses.isLoading
  const payOnline = !!siteConfig?.enableOnlinePayment && (online || siteConfig.enableCod === false)
  const canPay = payOnline || siteConfig?.enableCod !== false
  const invalidStock = items.some((i) => i.quantity > i.stock || i.quantity < 1)
  const back = () =>
    direct
      ? navigate((pageParams.from as PageName) || 'products', pageParams.previous as Record<string, unknown>)
      : navigate('cart')
  const login = () =>
    navigate('login', {
      returnTo: 'checkout',
      checkout: direct ? { ...pageParams, direct: { ...direct, quantity: qty } } : pageParams,
    })
  const backLabel = direct ? t('Back', 'ফিরে যান') : t('Back to cart', 'কার্টে ফিরুন')
  if (!items.length || loading)
    return (
      <PurchaseLayout back={back} backLabel={backLabel}>
        <div className="kk-auth">
          <div className="kk-card kk-stack">
            <h2>
              {loading
                ? t('Loading your addresses…', 'ঠিকানা লোড হচ্ছে…')
                : t('Your cart is empty', 'কার্ট খালি')}
            </h2>
            {!loading && (
              <button className="kk-primary" onClick={() => navigate('products')}>
                {t('Browse products', 'পণ্য দেখুন')}
              </button>
            )}
          </div>
        </div>
      </PurchaseLayout>
    )

  async function pay(orderId: string) {
    const response = await submitJSON('/api/payments/sslcommerz/initiate', { orderId })
    if (!response?.gatewayPageURL) throw new Error('Payment gateway unavailable')
    window.location.assign(response.gatewayPageURL)
  }
  async function place(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || loading) return
    setTried(true)
    setError(null)
    if (
      !pendingPayment &&
      ((!saved && !Object.values(validAddress(form)).every(Boolean)) ||
        (note.trim() && !cleanText(note, 500, true)))
    ) {
      const container = e.currentTarget
      requestAnimationFrame(() => container.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
      return
    }
    setBusy(true)
    try {
      if (pendingPayment) {
        await pay(pendingPayment)
        return
      }
      const current = cleanAddress(form)
      let addressId = saved?.id
      if (!saved && account && save) {
        const key = JSON.stringify(current)
        if (savedCopy.current?.key !== key) {
          const data = await submitJSON('/api/addresses', {
            ...addressPayload(current),
            userId: account.id,
            isDefault: !book.length,
          })
          savedCopy.current = { key, id: data.id }
        }
        addressId = savedCopy.current!.id
      }
      if (!attempt.current) attempt.current = { id: randomId(), key: randomId() }
      const order = await submitJSON('/api/orders', {
        clientRequestId: attempt.current.id,
        receiptSecret: attempt.current.key,
        userId: account?.id,
        buyNow: !!direct,
        ...(addressId
          ? { addressId }
          : { guestName: current.name, guestPhone: current.phone, guestAddress: addressLine(current) }),
        paymentMethod: payOnline ? 'online' : 'cod',
        shippingMethod: 'standard',
        orderNote: note.trim() || smart?.deliveryNote || undefined,
        couponCode: price.code || undefined,
        expectedTotal: price.total,
        items: items.map(({ productId, quantity }) => ({ productId, quantity })),
      })
      if (order.paymentMethod === 'online') {
        setPendingPayment(order.id)
        if (!direct)
          sessionStorage.setItem('kk_payment_cart_' + order.id, JSON.stringify(items.map((i) => i.id)))
        await pay(order.id)
        return
      }
      if (!direct) {
        setCoupon('')
        if (account) useAppStore.setState({ cartItems: [] })
        else await clearCart()
      }
      navigate('order-confirmation', { orderId: order.id, orderNumber: order.orderNumber })
    } catch (err) {
      if (err instanceof Error && /total changed|stock|payment method unavailable/i.test(err.message)) {
        if (direct) {
          try {
            const response = await fetch('/api/products/' + encodeURIComponent(direct.productId), {
              cache: 'no-store',
            })
            if (response.ok) {
              const { data } = await response.json()
              if (data?.id === direct.productId)
                setDirect({
                  ...direct,
                  price: data.price,
                  discountPrice: data.discountPrice,
                  stock: data.stock,
                })
            }
          } catch {
            /* Keep the last displayed price. The server rechecks on retry. */
          }
        }
        await Promise.all([direct ? Promise.resolve() : loadCart(), loadSiteConfig()])
        if (price.code) void price.retry()
      }
      setError(err)
      requestAnimationFrame(() =>
        document.getElementById('checkout-feedback')?.scrollIntoView({ block: 'center' }),
      )
    } finally {
      setBusy(false)
    }
  }
  const addressCard = saved && smart && (
    <div className="kk-stack">
      <div className="kk-card kk-stack" style={{ padding: 16, gap: 8 }}>
        <div className="kk-between">
          <h2>
            <Home size={18} />
            {t(
              smart.label,
              (
                { Home: 'বাসা', Office: 'অফিস', Family: 'পরিবার', Shop: 'দোকান', Other: 'অন্যান্য' } as Record<
                  string,
                  string
                >
              )[smart.label] || smart.label,
            )}
          </h2>
          <button
            type="button"
            className="kk-link"
            aria-expanded={choosing}
            onClick={() => setChoosing(!choosing)}
          >
            {choosing ? t('Close', 'বন্ধ করুন') : t('Change', 'বদলান')}
          </button>
        </div>
        <div className="kk-between">
          <strong>{saved.name}</strong>
          <span dir="ltr">{saved.phone}</span>
        </div>
        <p className="kk-muted">{localAddress(addressLine(smart), bn)}</p>
      </div>
      {choosing && (
        <>
          {book.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={a.id === saved.id}
              className={'kk-card text-left ' + (a.id === saved.id ? 'kk-selected' : '')}
              onClick={() => {
                setSelected(a.id)
                setChoosing(false)
              }}
            >
              <strong>
                {a.name} · {a.phone}
              </strong>
              <p className="kk-muted">{localAddress(addressLine(unpackSmartAddress(a)), bn)}</p>
            </button>
          ))}
          <button
            type="button"
            className="kk-link"
            onClick={() => {
              setNewAddress(true)
              setChoosing(false)
            }}
          >
            <Plus size={17} />
            {t('Use a new address', 'নতুন ঠিকানা দিন')}
          </button>
        </>
      )}
    </div>
  )
  const payment = (
    <div className="kk-stack">
      {!quick && (
        <h2>
          <CreditCard size={20} />
          {t('Payment method', 'পেমেন্ট পদ্ধতি')}
        </h2>
      )}
      <div
        className={
          siteConfig?.enableOnlinePayment && siteConfig.enableCod ? 'kk-pair kk-methods' : 'kk-stack'
        }
      >
        {siteConfig?.enableCod !== false && (
          <label className="kk-pay">
            <Banknote size={21} />
            {t('Cash on delivery', 'ক্যাশ অন ডেলিভারি')}
            <input
              type="radio"
              name="payment"
              className="ml-auto"
              checked={!payOnline}
              onChange={() => setOnline(false)}
            />
          </label>
        )}
        {siteConfig?.enableOnlinePayment && (
          <label className="kk-pay">
            <CreditCard size={20} />
            {t('Pay online', 'অনলাইন পেমেন্ট')}
            <input
              type="radio"
              name="payment"
              className="ml-auto"
              checked={payOnline}
              onChange={() => setOnline(true)}
            />
          </label>
        )}
      </div>
      <p className="kk-note">
        {payOnline
          ? t(
              'Pay via SSLCommerz. We’ll call to confirm the order.',
              'SSLCommerz দিয়ে পেমেন্ট করুন। অর্ডার নিশ্চিত করতে আমরা ফোন করব।',
            )
          : t(
              'We’ll call to confirm. Pay when you receive your order.',
              'অর্ডার নিশ্চিত করতে আমরা ফোন করব। পণ্য হাতে পেয়ে টাকা দিন।',
            )}
      </p>
    </div>
  )
  const notes = (
    <div>
      <button
        type="button"
        className="kk-link"
        aria-expanded={noteOpen}
        onClick={() => setNoteOpen(!noteOpen)}
      >
        <Plus size={16} />
        {t('Delivery note (optional)', 'ডেলিভারি নোট (ঐচ্ছিক)')}
      </button>
      {noteOpen && (
        <label className="kk-field">
          <textarea
            name="note"
            rows={2}
            maxLength={500}
            aria-label={t('Delivery note', 'ডেলিভারি নোট')}
            placeholder={t('e.g. Call before delivery', 'যেমন, আসার আগে ফোন দিন')}
            value={note}
            aria-invalid={tried && !!note.trim() && !cleanText(note, 500, true)}
            onChange={(e) => setNote(e.target.value)}
          />
          {tried && note.trim() && !cleanText(note, 500, true) && (
            <span className="kk-alert">{t('Use plain text for the note.', 'সাধারণ অক্ষরে লিখুন।')}</span>
          )}
        </label>
      )}
    </div>
  )
  const footer = (
    <>
      <p className="kk-note">
        {t('By placing your order you accept our ', 'অর্ডার করলে আমাদের ')}
        <PurchasePolicy slug="terms" label={t('terms', 'শর্তাবলি')} />
        {t(' and ', ' ও ')}
        <PurchasePolicy slug="delivery-policy" label={t('delivery policy', 'ডেলিভারি নীতি')} />
        {t('.', ' প্রযোজ্য হবে।')}
      </p>
      <div
        id="checkout-feedback"
        aria-live="polite"
        hidden={!error && !invalidStock && canPay && price.total > 0}
      >
        <p className="kk-error">
          {error
            ? messageFor(error, bn)
            : invalidStock
              ? t('Stock changed. Check the quantity.', 'পণ্যের পরিমাণ আবার দেখুন।')
              : !canPay
                ? t('No payment method is available.', 'পেমেন্ট পদ্ধতি পাওয়া যাচ্ছে না।')
                : t('Check your order total.', 'মোট টাকা যাচাই করুন।')}
        </p>
      </div>
      <div className={quick ? '' : 'kk-actions kk-form-footer'}>
        {!quick && (
          <div className="kk-compact">
            <span className="kk-note">{t('Total', 'সর্বমোট')}</span>
            <strong className="kk-total">{money(price.total)}</strong>
          </div>
        )}
        <button
          className="kk-primary"
          type="submit"
          disabled={
            busy ||
            (!pendingPayment &&
              (price.invalid || price.checking || price.total <= 0 || invalidStock || !canPay))
          }
        >
          {busy
            ? t('Please wait…', 'অপেক্ষা করুন…')
            : pendingPayment
              ? t('Retry payment', 'আবার পেমেন্ট করুন')
              : payOnline
                ? t('Continue to payment', 'পেমেন্ট করুন')
                : t('Place order', 'অর্ডার নিশ্চিত করুন')}
          <span className="kk-desktop"> · {money(price.total)}</span>
          <ArrowRight size={18} />
        </button>
      </div>
    </>
  )
  if (quick)
    return (
      <main className="kk" lang={language}>
        <form
          onSubmit={place}
          className="kk-quick"
          style={{ backgroundImage: 'url(' + JSON.stringify(items[0].image) + ')' }}
        >
          <section className="kk-card kk-stack">
            <div className="kk-between">
              <h2>{t('Quick order', 'দ্রুত অর্ডার')}</h2>
              <div className="kk-line">
                <LanguageButton />
                <button type="button" aria-label={backLabel} onClick={back}>
                  <X size={21} />
                </button>
              </div>
            </div>
            <fieldset className="kk-stack" disabled={busy || !!pendingPayment}>
              <Items items={items} change={direct ? setQty : undefined} />
              {addressCard}
              {payment}
              <div className="kk-stack kk-options">
                {notes}
                <Coupon price={price} />
              </div>
              <Totals {...price} />
              <button type="button" className="kk-link" onClick={() => setExpanded(true)}>
                {t('Open full checkout', 'সম্পূর্ণ অর্ডার ফর্ম খুলুন')}
              </button>
            </fieldset>
            {footer}
          </section>
        </form>
      </main>
    )
  return (
    <PurchaseLayout back={back} backLabel={backLabel}>
      <main className="kk-width">
        <div className="kk-heading kk-between">
          <h1>{t('Checkout', 'অর্ডার করুন')}</h1>
          {!account && (
            <button type="button" className="kk-link" onClick={login}>
              {t('Sign in', 'লগইন')}
            </button>
          )}
        </div>
        <form className="kk-grid" onSubmit={place} noValidate>
          <fieldset className="kk-stack" disabled={busy || !!pendingPayment}>
            <Items compact items={items} change={direct ? setQty : undefined} />
            <div className="kk-card kk-stack kk-address">
              <div className="kk-between">
                <h2>
                  <MapPin size={20} />
                  {t('Contact & address', 'যোগাযোগ ও ঠিকানা')}
                </h2>
                {newAddress && book.length > 0 && (
                  <button type="button" className="kk-link" onClick={() => setNewAddress(false)}>
                    {t('Saved addresses', 'সেভ করা ঠিকানা')}
                  </button>
                )}
              </div>
              {addresses.isError && account && (
                <p className="kk-muted">
                  {t(
                    'Saved addresses unavailable. Enter your address below.',
                    'সংরক্ষিত ঠিকানা পাওয়া যায়নি। নিচে ঠিকানা দিন।',
                  )}
                </p>
              )}
              {addressCard || (
                <>
                  <AddressFields value={form} change={change} submitted={tried} />
                  {account && (
                    <label className="kk-check">
                      <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
                      {t('Save for my next order', 'পরের অর্ডারের জন্য সেভ করুন')}
                    </label>
                  )}
                </>
              )}
              {notes}
            </div>
            <div className="kk-card">{payment}</div>
          </fieldset>
          <aside className="kk-card kk-sticky kk-stack">
            <div className="kk-between">
              <h2>
                <ShoppingBag size={19} />
                {t('Your order', 'আপনার অর্ডার')}
              </h2>
              {!direct && (
                <button className="kk-link" type="button" onClick={back}>
                  {t('Edit cart', 'কার্ট বদলান')}
                </button>
              )}
            </div>
            <fieldset className="kk-stack" disabled={busy || !!pendingPayment}>
              <div className="kk-desktop">
                <Items items={items} change={direct ? setQty : undefined} />
              </div>
              <Coupon price={price} />
            </fieldset>
            <Totals {...price} />
            <Estimate />
            {footer}
          </aside>
        </form>
      </main>
    </PurchaseLayout>
  )
}
