'use client'

import { useState } from 'react'
import Image from 'next/image'
import { X, Minus, Plus, ShoppingBag, Trash2, Truck, Gift, Sparkles, Tag, BadgeCheck, RotateCcw, ArrowRight, Package } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useAppStore } from '@/lib/store'
import { safeNum } from '@/lib/utils'
import { toast } from 'sonner'

import {useSuggestions,type SuggestedProduct} from './useSuggestions'
import {Coupon,usePricing} from './OrderSummary'
import {LanguageButton,useLanguage} from './PurchaseUI'

export default function CartSidebar() {
  const {
    isCartOpen,
    setCartOpen,
    cartItems,
    removeFromCart,
    updateQuantity,
    clearCart,
    totalItems,
    siteConfig,
    navigate,
    addToCart,
  } = useAppStore()

  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const {t,num,money:formatPrice,product:productName,unit}=useLanguage()
  const suggestedProducts=useSuggestions(cartItems,isCartOpen&&cartItems.length>0)
  const pricing=usePricing(cartItems)
  const appliedCoupon=pricing.code&&!pricing.invalid ? {code:pricing.code,discount:pricing.discount} : null
  const freeShippingThreshold = safeNum(siteConfig?.freeShippingThreshold, 2000)
  const currentSubtotal = pricing.subtotal
  const itemCount = safeNum(totalItems(), 0)
  const shippingProgress = freeShippingThreshold > 0 ? Math.min((currentSubtotal / freeShippingThreshold) * 100, 100) : 100
  const isFreeShipping = freeShippingThreshold > 0 && currentSubtotal >= freeShippingThreshold
  const estimatedShipping = pricing.delivery

  // Calculate total savings from discounts
  const discountSavings = cartItems.reduce((sum, item) => {
    const p = safeNum(item.price)
    const dp = item.discountPrice != null ? safeNum(item.discountPrice) : null
    const q = safeNum(item.quantity, 1)
    if (dp != null && dp < p) {
      return sum + (p - dp) * q
    }
    return sum
  }, 0)

  const couponDiscount = safeNum(appliedCoupon?.discount, 0)
  const totalSavings = safeNum(discountSavings + couponDiscount, 0)
  const estimatedTotal = Math.max(0,pricing.total)
  const amountToFreeShipping = Math.max(0, safeNum(freeShippingThreshold - currentSubtotal, 0))

  const handleQuantityChange = async (cartItemId: string, newQty: number) => {
    if (newQty < 1) return
    setUpdatingId(cartItemId)
    try {
      await updateQuantity(cartItemId, newQty)
    } finally {
      setUpdatingId(null)
    }
  }

  const handleRemove = async (cartItemId: string) => {
    setRemovingId(cartItemId)
    try {
      await removeFromCart(cartItemId)
    } finally {
      setRemovingId(null)
    }
  }

  const handleCheckout = () => {
    setCartOpen(false)
    navigate('checkout')
  }

  const handleAddSuggestion = async (product: SuggestedProduct) => {
    try {
      await addToCart({
        productId: product.id,
        productName: product.name,
        price: product.price,
        discountPrice: product.discountPrice,
        quantity: 1,
        unit: product.unit,
        image: product.image || '/placeholder.png',
        stock: product.stock,
      })
      toast.success(productName(product.name)+t(' added to cart',' কার্টে যোগ হয়েছে'))
    } catch {
      toast.error(t('Failed to add to cart','কার্টে যোগ করা যায়নি'))
    }
  }

  // ── Clear cart handler ──
  const handleClearCart = async () => {
    try {
      await clearCart()
      toast.success(t('Cart cleared','কার্ট খালি হয়েছে'))
    } catch {
      toast.error(t('Failed to clear cart','কার্ট খালি করা যায়নি'))
    }
  }

  return (
    <Sheet open={isCartOpen} onOpenChange={setCartOpen}>
      <SheetContent className="flex flex-col w-full sm:max-w-md p-0">
        {/* Header */}
        <SheetHeader className="px-6 pt-6 pb-4 border-b">
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-primary" />
            {t('Shopping cart','কার্ট')} <LanguageButton/>
            {itemCount > 0 && (
              <motion.span
                key={num(itemCount)}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="inline-flex items-center justify-center min-w-[22px] h-[22px] rounded-full bg-primary text-primary-foreground text-xs font-bold px-1.5"
              >
                {num(itemCount)}
              </motion.span>
            )}
          </SheetTitle>
          <SheetDescription className="sr-only">{t('Your shopping cart items','কার্টের পণ্য')}</SheetDescription>
        </SheetHeader>

        {cartItems.length === 0 ? (
          /* ── Empty Cart State ── */
          <div className="flex-1 flex flex-col items-center justify-center gap-6 p-8">
            {/* Friendly illustration */}
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 15 }}
              className="relative"
            >
              <div className="h-32 w-32 rounded-full bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center">
                <ShoppingBag className="h-14 w-14 text-primary/25" strokeWidth={1.5} />
              </div>
              {/* Floating sparkles */}
              <motion.div
                className="absolute -top-2 -right-2 h-8 w-8 rounded-full bg-amber-100 flex items-center justify-center"
                animate={{ y: [0, -5, 0], rotate: [0, 10, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
              </motion.div>
              <motion.div
                className="absolute -bottom-1 -left-1 h-7 w-7 rounded-full bg-emerald-100 flex items-center justify-center"
                animate={{ y: [0, 5, 0], rotate: [0, -10, 0] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
              >
                <Package className="h-3.5 w-3.5 text-emerald-500" />
              </motion.div>
            </motion.div>

            <div className="text-center space-y-2">
              <h3 className="font-semibold text-lg">{t('Your cart is empty','কার্ট খালি')}</h3>
              <p className="text-muted-foreground text-sm max-w-[240px]">
                {t('No products added yet.','এখনও কোনো পণ্য যোগ করেননি।')}
              </p>
            </div>
            <Button
              className="gap-2 min-w-[200px] shadow-lg shadow-primary/20"
              onClick={() => {
                setCartOpen(false)
                navigate('products')
              }}
            >
              <ShoppingBag className="h-4 w-4" />
              {t('Start Shopping','কেনাকাটা শুরু করুন')}
              <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-primary gap-1"
              onClick={() => {
                setCartOpen(false)
                navigate('products')
              }}
            >
              <Gift className="h-4 w-4" />
              {t('Check out our offers','অফার দেখুন')}
            </Button>
          </div>
        ) : (
          <>
            {/* ── Free Shipping Progress Bar ── */}
            <div className="px-6 py-3 bg-gradient-to-r from-primary/5 to-primary/[0.02] border-b">
              {freeShippingThreshold <= 0 ? <p className="text-sm text-muted-foreground">{t("Delivery is calculated by weight.","ওজন অনুযায়ী ডেলিভারি চার্জ।")}</p> : isFreeShipping ? (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2 text-primary text-sm font-medium"
                >
                  <Truck className="h-4 w-4 shrink-0" />
                  <span>{t('You qualify for FREE shipping!','আপনি ফ্রি ডেলিভারি পাচ্ছেন!')}</span>
                  <motion.span
                    animate={{ scale: [1, 1.3, 1] }}
                    transition={{ duration: 0.5 }}
                    className="text-lg"
                  >
                    🎉
                  </motion.span>
                </motion.div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="text-muted-foreground">
                        {t('Add '+formatPrice(amountToFreeShipping)+' for free shipping','আর '+formatPrice(amountToFreeShipping)+' কিনলেই ফ্রি ডেলিভারি')}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatPrice(currentSubtotal)} / {formatPrice(freeShippingThreshold)}</span>
                  </div>
                  <div className="relative h-2.5 rounded-full bg-muted overflow-hidden">
                    <motion.div
                      className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(shippingProgress, 100)}%` }}
                      transition={{ duration: 0.6, ease: 'easeOut' }}
                    />
                    {/* Truck icon moving along the progress */}
                    <motion.div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-10"
                      animate={{ left: `${Math.min(shippingProgress, 95)}%` }}
                      transition={{ duration: 0.6, ease: 'easeOut' }}
                    >
                      <div className="h-4 w-4 rounded-full bg-emerald-500 flex items-center justify-center shadow-sm ring-2 ring-white">
                        <Truck className="h-2.5 w-2.5 text-white" />
                      </div>
                    </motion.div>
                  </div>
                </div>
              )}
            </div>

            {/* ── Savings Banner ── */}
            <AnimatePresence>
              {totalSavings > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="px-6 py-2.5 bg-emerald-50 border-b border-emerald-100"
                >
                  <div className="flex items-center gap-2 text-emerald-700 text-sm font-medium">
                    <BadgeCheck className="h-4 w-4 shrink-0" />
                    <span>{t('You save','সাশ্রয়')} <span className="font-bold">{formatPrice(totalSavings)}</span></span>
                    {discountSavings > 0 && couponDiscount > 0 && (
                      <span className="text-xs text-emerald-600/70">
                        ({formatPrice(discountSavings)} {t('discounts','ছাড়')} + {formatPrice(couponDiscount)} {t('coupon','কুপন')})
                      </span>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* ── Cart Items ── */}
            <ScrollArea className="flex-1">
              <div className="space-y-1 p-4">
                <AnimatePresence mode="popLayout">
                  {cartItems.map((item, index) => {
                    const price = item.discountPrice != null ? item.discountPrice : item.price
                    const hasDiscount = item.discountPrice != null && item.discountPrice < item.price
                    const qty = Number(item.quantity) || 1
                    const itemPrice = Number(price) || 0
                    const originalPrice = Number(item.price) || 0
                    const itemSavings = hasDiscount ? (originalPrice - itemPrice) * qty : 0
                    return (
                      <motion.div
                        key={`cart-${item.id}-${index}`}
                        layout
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -40, scale: 0.95 }}
                        transition={{ duration: 0.25, type: 'spring', stiffness: 300, damping: 25 }}
                        className={`flex gap-3 p-3 rounded-xl border border-transparent hover:border-border/40 hover:bg-muted/30 transition-all duration-200 group/item ${
                          removingId === item.id ? 'opacity-0 scale-95 translate-x-4' : 'opacity-100'
                        }`}
                      >
                        {/* Product Image with quantity badge */}
                        <div className="relative h-20 w-20 rounded-lg overflow-hidden bg-muted/30 flex-shrink-0 ring-1 ring-border/50">
                          <Image
                            src={item.image}
                            alt={item.productName}
                            fill
                            className="object-cover"
                            sizes="80px"
                          />
                          {/* Quantity badge on image */}
                          <AnimatePresence>
                            {qty > 1 && (
                              <motion.div
                                initial={{ scale: 0 }}
                                animate={{ scale: 1 }}
                                exit={{ scale: 0 }}
                                className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shadow-sm ring-2 ring-background"
                              >
                                {num(qty)}x
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Product Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-1">
                            <h4 className="text-sm font-medium line-clamp-2 leading-tight">{productName(item.productName)}</h4>
                            <button
                              className="h-9 w-9 flex items-center justify-center rounded-md text-muted-foreground/50 hover:text-red-500 hover:bg-red-50 transition-all duration-150 opacity-0 group-hover/item:opacity-100 shrink-0"
                              onClick={() => handleRemove(item.id)}
                              aria-label={t('Remove item','পণ্য সরান')}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">/{unit(item.unit)}</p>

                          {/* Price with strikethrough for discount */}
                          <div className="flex items-baseline gap-1.5 mt-1">
                            <motion.span
                              key={`price-${itemPrice * qty}`}
                              initial={{ scale: 1.1, color: '#059669' }}
                              animate={{ scale: 1, color: undefined }}
                              transition={{ duration: 0.3 }}
                              className="text-sm font-bold text-primary"
                            >
                              {formatPrice(itemPrice * qty)}
                            </motion.span>
                            {hasDiscount && (
                              <span className="text-xs text-muted-foreground line-through">
                                {formatPrice(originalPrice * qty)}
                              </span>
                            )}
                          </div>

                          {/* Item savings */}
                          {itemSavings > 0 && (
                            <p className="text-[10px] text-emerald-600 font-medium mt-0.5">
                              {t('Save','ছাড়')} {formatPrice(itemSavings)}
                            </p>
                          )}

                          {/* Quantity Controls */}
                          <div className="flex items-center justify-between mt-2">
                            <div className="flex items-center rounded-lg border bg-background overflow-hidden">
                              <button
                                className="h-9 w-9 flex items-center justify-center hover:bg-primary/10 text-primary transition-all duration-150 active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed"
                                onClick={() => handleQuantityChange(item.id, item.quantity - 1)}
                                disabled={updatingId === item.id}
                                aria-label={t('Decrease quantity','পরিমাণ কমান')}
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <motion.span
                                key={qty}
                                initial={{ scale: 1.3 }}
                                animate={{ scale: 1 }}
                                transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                                className="h-9 w-10 flex items-center justify-center text-sm font-semibold border-x"
                              >
                                {num(qty)}
                              </motion.span>
                              <button
                                className="h-9 w-9 flex items-center justify-center hover:bg-primary/10 text-primary transition-all duration-150 active:scale-90 disabled:opacity-40 disabled:cursor-not-allowed"
                                onClick={() => handleQuantityChange(item.id, item.quantity + 1)}
                                disabled={updatingId === item.id || item.quantity >= item.stock}
                                aria-label={t('Increase quantity','পরিমাণ বাড়ান')}
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>

                            {/* Delete button (always visible on mobile) */}
                            <button
                              className="h-9 w-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-50 transition-all duration-150 active:scale-90 sm:opacity-0 sm:group-hover/item:opacity-100"
                              onClick={() => handleRemove(item.id)}
                              aria-label={t('Remove item','পণ্য সরান')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
              </div>
            </ScrollArea>

            <div className="px-6 py-2 border-t"><Coupon price={pricing}/></div>

            {/* ── Frequently Bought Together ── */}
            {suggestedProducts.length > 0 && (
              <div className="px-6 py-3 border-t bg-muted/10">
                <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground mb-2">
                  <Sparkles className="h-3.5 w-3.5 text-secondary" />
                  {t('Customers also bought','আরও পণ্য দেখুন')}
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                  {suggestedProducts.map((product) => {
                    const effectivePrice = product.discountPrice ?? product.price
                    return (
                      <motion.button
                        key={product.id}
                        className="flex items-center gap-2 p-2 rounded-lg border border-border/50 bg-background hover:shadow-sm hover:border-primary/30 transition-all shrink-0 group/sug"
                        onClick={() => handleAddSuggestion(product)}
                        whileTap={{ scale: 0.97 }}
                      >
                        <div className="h-10 w-10 rounded-md bg-muted/30 overflow-hidden relative shrink-0">
                          <Image
                            src={product.image || '/placeholder.png'}
                            alt={product.name}
                            fill
                            className="object-cover"
                            sizes="40px"
                          />
                        </div>
                        <div className="text-left min-w-0 max-w-[120px]">
                          <p className="text-xs font-medium line-clamp-1">{productName(product.name)}</p>
                          <p className="text-xs font-bold text-primary">{formatPrice(effectivePrice)}</p>
                        </div>
                        <Plus className="h-3.5 w-3.5 text-muted-foreground group-hover/sug:text-primary transition-colors shrink-0" />
                      </motion.button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* ── Cart Summary & Actions ── */}
            <div className="border-t px-6 py-4 space-y-3 bg-background">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t('Subtotal','পণ্যের দাম')} ({num(itemCount)})</span>
                  <span className="font-medium">{formatPrice(currentSubtotal)}</span>
                </div>

                {appliedCoupon && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-emerald-600 flex items-center gap-1">
                      <Tag className="h-3 w-3" />
                      {t('Coupon','কুপন')} ({appliedCoupon.code})
                    </span>
                    <span className="font-medium text-emerald-600">-{formatPrice(couponDiscount)}</span>
                  </div>
                )}

                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{t('Shipping','ডেলিভারি')}</span>
                  {isFreeShipping ? (
                    <span className="font-medium text-primary">{t('FREE','ফ্রি')}</span>
                  ) : (
                    <span className="font-medium">{formatPrice(estimatedShipping)}</span>
                  )}
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{t('Total','মোট')}</span>
                  <motion.span
                    key={estimatedTotal}
                    initial={{scale:1.08}}
                    animate={{ scale: 1 }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                    className="text-lg font-bold text-primary"
                  >
                    {formatPrice(estimatedTotal)}
                  </motion.span>
                </div>
                {freeShippingThreshold > 0 && !isFreeShipping && (
                  <p className="text-xs text-muted-foreground">
                    {t('Free delivery on orders of','ফ্রি ডেলিভারি')} {formatPrice(freeShippingThreshold)}+
                  </p>
                )}
              </div>

              <SheetFooter className="gap-2 sm:gap-2 p-0">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setCartOpen(false)
                    navigate('cart')
                  }}
                >
                  {t('View Cart','কার্ট দেখুন')}
                </Button>
                <Button className="flex-1 gap-2 shadow-lg shadow-primary/20" disabled={pricing.invalid||pricing.checking} onClick={handleCheckout}>
                  {t('Checkout','অর্ডার করুন')}
                  <span className="text-xs opacity-80">{formatPrice(estimatedTotal)}</span>
                </Button>
              </SheetFooter>

              {/* Clear cart */}
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-xs text-muted-foreground hover:text-red-500 gap-1.5"
                onClick={handleClearCart}
              >
                <RotateCcw className="h-3 w-3" />
                {t('Clear Cart','কার্ট খালি করুন')}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
