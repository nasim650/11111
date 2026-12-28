'use client'

import { useState } from 'react'
import { ArrowRight, Heart, ShoppingBag, Trash2 } from 'lucide-react'
import { useAppStore } from '@/lib/store'
import { Coupon, Estimate, Items, Totals, usePricing } from '../shared/OrderSummary'
import { PurchaseLayout, useLanguage } from '../shared/PurchaseUI'
import { useSuggestions } from '../shared/useSuggestions'

export default function CartPage() {
  const {
    cartItems,
    navigate,
    addToWishlist,
    addToCart,
    clearCart,
    updateQuantity,
    removeFromCart,
    wishlistItems,
    cartLoading,
  } = useAppStore()
  const { t, money, product, num, unit } = useLanguage()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const price = usePricing(cartItems)
  const more = price.freeShippingThreshold > 0 ? Math.max(0, price.freeShippingThreshold - price.subtotal) : 0
  const suggested = useSuggestions(cartItems, true)
  const shop = () => navigate('products')
  const count = cartItems.reduce((n, i) => n + i.quantity, 0)
  async function run(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setConfirm(false)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }
  return (
    <PurchaseLayout back={shop} backLabel={t('Continue shopping', 'আরও কিনুন')}>
      <main className="kk-width">
        <div className="kk-heading kk-between">
          <h1>
            {t('Shopping cart', 'আপনার কার্ট')} · {num(count)}
          </h1>
          {count > 0 && (
            <button className="kk-link" disabled={busy} onClick={() => setConfirm(!confirm)}>
              <Trash2 size={16} />
              {t('Clear cart', 'কার্ট খালি করুন')}
            </button>
          )}
        </div>
        <div className="kk-grid">
          <div className="kk-stack">
            {confirm && (
              <div className="kk-card kk-stack">
                <h2>{t('Remove all items?', 'সব পণ্য সরিয়ে দেবেন?')}</h2>
                <div className="kk-pair">
                  <button className="kk-secondary" onClick={() => setConfirm(false)}>
                    {t('Cancel', 'বাতিল')}
                  </button>
                  <button className="kk-primary" onClick={() => run(clearCart)}>
                    {t('Remove all', 'সব সরান')}
                  </button>
                </div>
              </div>
            )}
            {count === 0 && (
              <div className="kk-card kk-stack">
                <h2>
                  <ShoppingBag />
                  {cartLoading ? t('Loading…', 'লোড হচ্ছে…') : t('Your cart is empty', 'কার্ট খালি')}
                </h2>
                <button className="kk-primary" onClick={shop}>
                  {t('Browse products', 'পণ্য দেখুন')}
                </button>
              </div>
            )}
            {cartItems.map((item) => {
              const wished = wishlistItems.some((w) => w.productId === item.productId)
              return (
                <fieldset key={item.id} className="kk-card kk-stack" disabled={busy}>
                  <Items items={[item]} change={(n) => run(() => updateQuantity(item.id, n))} />
                  {item.quantity > item.stock && (
                    <p className="kk-alert">
                      {t('Not enough stock. Available ', 'পর্যাপ্ত মজুত নেই। আছে ') + num(item.stock)}
                    </p>
                  )}
                  <div className="kk-between flex-wrap">
                    <div className="kk-line">
                      <button className="kk-link" onClick={() => run(() => removeFromCart(item.id))}>
                        <Trash2 size={16} />
                        {t('Remove', 'সরান')}
                      </button>
                      <button
                        className="kk-link"
                        disabled={wished}
                        onClick={() =>
                          run(() =>
                            addToWishlist({
                              productId: item.productId,
                              productName: item.productName,
                              price: item.price,
                              discountPrice: item.discountPrice,
                              image: item.image,
                            }),
                          )
                        }
                      >
                        <Heart size={16} fill={wished ? 'currentColor' : 'none'} />
                        {wished ? t('Saved', 'সেভ করা হয়েছে') : t('Save for later', 'পছন্দে রাখুন')}
                      </button>
                    </div>
                    <strong>
                      {item.discountPrice != null && item.discountPrice < item.price && (
                        <del className="kk-muted">{money(item.price * item.quantity)} </del>
                      )}
                      {money((item.discountPrice ?? item.price) * item.quantity)}
                    </strong>
                  </div>
                </fieldset>
              )
            })}
            {suggested.length > 0 && (
              <div className="kk-card kk-stack">
                <h2>{t('You may also like', 'আপনার পছন্দ হতে পারে')}</h2>
                {suggested.map((p) => (
                  <div className="kk-item" key={p.id}>
                    <img src={p.image} width={56} height={56} alt="" />
                    <div>
                      <strong>{product(p.name)}</strong>
                      <p className="kk-muted">
                        {money(p.discountPrice ?? p.price)} · {unit(p.unit)}
                      </p>
                    </div>
                    <button
                      className="kk-link"
                      disabled={busy}
                      onClick={() =>
                        run(() =>
                          addToCart({
                            productId: p.id,
                            productName: p.name,
                            quantity: 1,
                            price: p.price,
                            stock: p.stock,
                            unit: p.unit,
                            discountPrice: p.discountPrice,
                            image: p.image,
                          }),
                        )
                      }
                    >
                      {t('+ Add', '+ যোগ করুন')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          {count > 0 && (
            <aside className="kk-card kk-sticky kk-stack">
              <h2>{t('Order summary', 'অর্ডারের হিসাব')}</h2>
              <Coupon price={price} />
              <Totals {...price} />
              <p className="kk-muted">{t("Total shipping weight: ", "মোট ডেলিভারির ওজন: ")}{num(price.weightKg)} {t("kg", "কেজি")}</p>
              {more > 0 && (
                <p className="kk-muted">
                  {t(
                    'Add ' + money(more) + ' for free delivery.',
                    'আর ' + money(more) + ' কিনলেই ফ্রি ডেলিভারি।',
                  )}
                </p>
              )}
              <Estimate />
              <div className="kk-actions kk-form-footer">
                <strong className="kk-compact kk-total">{money(price.total)}</strong>
                <button
                  className="kk-primary"
                  disabled={
                    busy || price.checking || price.invalid || cartItems.some((i) => i.quantity > i.stock)
                  }
                  onClick={() => navigate('checkout')}
                >
                  {t('Checkout', 'অর্ডার করুন')}
                  <ArrowRight size={18} />
                </button>
              </div>
            </aside>
          )}
        </div>
      </main>
    </PurchaseLayout>
  )
}
