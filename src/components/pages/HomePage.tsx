'use client'

import { slugFromProductPath } from '@/lib/product-url'
import { useEffect, useState, useRef, useMemo } from 'react'
import Image from 'next/image'
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ShieldCheck,
  Truck,
  RefreshCw,
  Leaf,
  Star,
  ArrowRight,
  Sparkles,
  Clock,
  Zap,
  X,
  Flame,
  Gift,
  GripHorizontal,
  ShoppingCart,
  Loader2,
  Check,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useAppStore, type PageName } from '@/lib/store'
import { extractItems } from '@/lib/api'
import ProductCard from '@/components/shared/ProductCard'
import { toast } from 'sonner'
import type { Banner, Category, Product, HomeInitialData } from '@/lib/home-data'
import { defaultShippingSettings } from '@/lib/shipping'

// Bengali category names mapping
const bengaliCategoryNames: Record<string, string> = {
  'Honey & Jaggery': 'মধু ও গুড়',
  'Ghee & Oils': 'ঘি ও তেল',
  'Rice & Grains': 'চাল ও শস্য',
  'Spices & Masala': 'মশলা',
  'Sweets & Snacks': 'মিষ্টি ও স্ন্যাকস',
  'Tea & Beverages': 'চা ও পানীয়',
  'Pickles & Chutney': 'আচার ও চাটনি',
  'Dry Fruits & Nuts': 'শুকনো ফল ও বাদাম',
  'Deshi Gur': 'দেশি গুড়',
  'Organic Products': 'জৈব পণ্য',
  'Special Combos': 'স্পেশাল কম্বো',
}

// ── Animated Section Wrapper ──
function AnimatedSection({ children, className, delay = 0, style }: {
  children: React.ReactNode
  className?: string
  delay?: number
  style?: React.CSSProperties
}) {
  const ref = useRef<HTMLDivElement>(null)

  return (
    <div
      ref={ref}
      className={className}
      style={style}
    >
      {children}
    </div>
  )
}

// ── Unified Section Header ──
function SectionHeader({
  title,
  onViewAll,
}: {
  title: string
  onViewAll?: () => void
}) {
  return (
    <div className="flex items-center justify-between mb-4">
      <h2 className="text-lg md:text-xl font-bold text-foreground tracking-tight">
        {title}
      </h2>
      {onViewAll && (
        <button
          onClick={onViewAll}
          className="text-xs font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-0.5 transition-colors"
        >
          View All <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

// ── Compact Flash Sale Countdown ──
function FlashSaleCountdown({ endDate }: { endDate?: string }) {
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0 })

  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date()
      const end = endDate ? new Date(endDate) : new Date()
      if (!endDate) end.setHours(23, 59, 59, 999)
      const diff = Math.max(end.getTime() - now.getTime(), 0)
      setTimeLeft({
        hours: Math.floor(diff / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
      })
    }
    updateCountdown()
    const timer = setInterval(updateCountdown, 1000)
    return () => clearInterval(timer)
  }, [])

  const pad = (n: number) => n.toString().padStart(2, '0')

  return (
    <span className="font-mono text-sm font-bold text-white tabular-nums">
      {pad(timeLeft.hours)}:{pad(timeLeft.minutes)}:{pad(timeLeft.seconds)}
    </span>
  )
}

// ── Hero Banner Carousel ──
function HeroBannerCarousel({ banners, navigate }: {
  banners: Banner[]
  navigate: (page: PageName, params?: Record<string, unknown>) => void
}) {
  const [currentBanner, setCurrentBanner] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [progress, setProgress] = useState(0)
  const [scrollY, setScrollY] = useState(0)
  const intervalRef = useRef<NodeJS.Timeout | null>(null)

  // Parallax scroll tracking
  useEffect(() => {
    const handleScroll = () => {
      setScrollY(window.scrollY)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Auto-play with progress
  useEffect(() => {
    if (banners.length <= 1 || isPaused) return

    const SLIDE_DURATION = 5000
    const TICK = 50
    let elapsed = 0

    intervalRef.current = setInterval(() => {
      elapsed += TICK
      setProgress((elapsed / SLIDE_DURATION) * 100)

      if (elapsed >= SLIDE_DURATION) {
        elapsed = 0
        setCurrentBanner((prev) => (prev + 1) % banners.length)
        setProgress(0)
      }
    }, TICK)

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [banners.length, isPaused, currentBanner])

  const handlePrev = () => {
    setCurrentBanner((prev) => (prev - 1 + banners.length) % banners.length)
    setProgress(0)
  }

  const handleNext = () => {
    setCurrentBanner((prev) => (prev + 1) % banners.length)
    setProgress(0)
  }

  const handleDotClick = (idx: number) => {
    setCurrentBanner(idx)
    setProgress(0)
  }

  if (banners.length === 0) return null

  const activeBanner = banners[currentBanner] ?? banners[0]
  const desktopImage = activeBanner.desktopImage || activeBanner.mobileImage
  const mobileImage = activeBanner.mobileImage || activeBanner.desktopImage

  // Parallax offset - capped at 60px
  const parallaxOffset = Math.min(scrollY * 0.3, 60)

  return (
    <div
      className={`relative overflow-hidden bg-muted ${activeBanner.mobileImage ? "aspect-square sm:aspect-[4/3] md:aspect-auto md:h-[400px] lg:h-[480px]" : "h-52 sm:h-72 md:h-[400px] lg:h-[480px]"}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentBanner}
          initial={{ opacity: 0, x: 60 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -60 }}
          transition={{ duration: 0.5, ease: 'easeInOut' }}
          className="absolute inset-0"
        >
          {desktopImage ? (
            <>
              {/* Parallax image container */}
              <div
                className="absolute inset-0 w-full h-full"
                style={{ transform: `translateY(${parallaxOffset}px) scale(1.1)` }}
              >
                <picture className="relative block h-full w-full">
                  {/* Use art-directed mobile assets, with the desktop image as fallback. */}
                  {mobileImage && <source media="(max-width: 767px)" srcSet={mobileImage} />}
                  <Image
                    src={desktopImage}
                    alt={activeBanner.title}
                    fill
                    unoptimized
                    className="object-cover"
                    loading={currentBanner === 0 ? 'eager' : 'lazy'}
                    fetchPriority={currentBanner === 0 ? 'high' : 'auto'}
                    sizes="100vw"
                  />
                </picture>
              </div>
              {/* Gradient overlays - enhanced for text readability */}
              <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/50 to-black/20" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />
              {/* Subtle emerald tint */}
              <div className="absolute inset-0 bg-emerald-900/10" />
              {/* Content */}
              <div className="absolute inset-0 flex items-end pb-8">
                <div className="px-4 md:px-12 lg:px-16 max-w-full sm:max-w-2xl pr-12 sm:pr-0">
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2, duration: 0.5 }}
                  >
                    <h1 className="text-lg sm:text-3xl md:text-5xl font-extrabold text-white mb-2 leading-tight line-clamp-2">
                      {activeBanner.title}
                    </h1>
                  </motion.div>
                  {activeBanner.subtitle && (
                    <motion.p
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.35, duration: 0.5 }}
                      className="text-xs sm:text-base md:text-xl text-white/90 mb-4 max-w-lg line-clamp-2"
                    >
                      {activeBanner.subtitle}
                    </motion.p>
                  )}
                  {activeBanner.ctaText && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.5, duration: 0.5 }}
                    >
                      <Button
                        size="sm"
                        className="bg-amber-500 hover:bg-amber-600 text-white font-semibold px-5 h-10 sm:h-12 text-sm shadow-lg rounded-full"
                        onClick={() => {
                          const banner = activeBanner
                          if (banner.ctaLink) {
                            if (banner.ctaLink.startsWith('/')) {
                              const slug = slugFromProductPath(banner.ctaLink)
                              if (slug) navigate('product-detail', { slug })
                              else navigate('products')
                            } else {
                              if (/^https:\/\//i.test(banner.ctaLink)) window.open(banner.ctaLink, '_blank', 'noopener,noreferrer')
                            }
                          } else {
                            navigate('products')
                          }
                        }}
                      >
                        {activeBanner.ctaText}
                        <ArrowRight className="h-4 w-4 ml-1" />
                      </Button>
                    </motion.div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{ backgroundColor: activeBanner.bgColor || '#1B4332' }}
            >
              <div className="text-center text-white px-6">
                <h1 className="text-lg sm:text-3xl md:text-5xl font-bold mb-3">
                  {activeBanner.title}
                </h1>
                {activeBanner.subtitle && (
                  <p className="text-base sm:text-xl opacity-90 mb-4">
                    {activeBanner.subtitle}
                  </p>
                )}
                {activeBanner.ctaText && (
                  <Button
                    size="lg"
                    className="bg-amber-500 hover:bg-amber-600 text-white font-semibold mt-2 rounded-full"
                    onClick={() => {
                      const banner = activeBanner
                      if (banner.ctaLink) {
                        if (banner.ctaLink.startsWith('/')) {
                          const slug = slugFromProductPath(banner.ctaLink)
                          if (slug) navigate('product-detail', { slug })
                          else navigate('products')
                        } else {
                          if (/^https:\/\//i.test(banner.ctaLink)) window.open(banner.ctaLink, '_blank', 'noopener,noreferrer')
                        }
                      }
                    }}
                  >
                    {activeBanner.ctaText}
                    <ArrowRight className="h-5 w-5 ml-2" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Carousel Controls */}
      {banners.length > 1 && (
        <>
          <button
            className="absolute left-3 md:left-6 top-1/2 -translate-y-1/2 bg-black/20 backdrop-blur-sm hover:bg-black/40 rounded-full p-2 md:p-3 shadow-lg transition-all hover:scale-110 z-20"
            onClick={handlePrev}
            aria-label="Previous banner"
          >
            <ChevronLeft className="h-5 w-5 md:h-6 md:w-6 text-white" />
          </button>
          <button
            className="absolute right-3 md:right-6 top-1/2 -translate-y-1/2 bg-black/20 backdrop-blur-sm hover:bg-black/40 rounded-full p-2 md:p-3 shadow-lg transition-all hover:scale-110 z-20"
            onClick={handleNext}
            aria-label="Next banner"
          >
            <ChevronRight className="h-5 w-5 md:h-6 md:w-6 text-white" />
          </button>
          {/* Dot indicators with progress */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-20">
            {banners.map((_, idx) => (
              <button
                key={idx}
                className="relative h-2.5 rounded-full transition-all duration-300 overflow-hidden"
                style={{
                  width: idx === currentBanner ? '32px' : '10px',
                }}
                onClick={() => handleDotClick(idx)}
                aria-label={`Go to slide ${idx + 1}`}
              >
                <div className={`absolute inset-0 rounded-full ${idx === currentBanner ? 'bg-white/40' : 'bg-white/40'}`} />
                {idx === currentBanner && (
                  <motion.div
                    className="absolute inset-0 bg-white rounded-full"
                    initial={{ width: '0%' }}
                    animate={{ width: `${progress}%` }}
                    transition={{ duration: 0.05 }}
                  />
                )}
              </button>
            ))}
          </div>

          {/* Mobile Swipe Indicator */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 2 }}
            className="sm:hidden absolute bottom-12 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-black/30 backdrop-blur-sm rounded-full px-3 py-1"
          >
            <GripHorizontal className="h-3 w-3 text-white/70" />
            <span className="text-[10px] text-white/70 font-medium">Swipe</span>
          </motion.div>
        </>
      )}
    </div>
  )
}

// ── Category Section (Compact & Product-Focused) ──
function CategorySection({ categories, navigate }: {
  categories: Category[]
  navigate: (page: PageName, params?: Record<string, unknown>) => void
}) {
  if (categories.length === 0) return null

  const displayCategories = categories.slice(0, 10)

  return (
    <section className="py-6 md:py-8 bg-stone-50 dark:bg-stone-950/30">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Compact Header: Left "Categories", Right "View All →" */}
        <div className="flex items-center justify-between mb-3 md:mb-4">
          <h2 className="text-lg md:text-xl font-bold tracking-tight text-foreground">
            Categories
          </h2>
          <button
            onClick={() => navigate('products')}
            className="text-xs font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-1 transition-colors"
          >
            View All <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Responsive Horizontal Scroll on Mobile, Grid on Desktop */}
        <div className="flex overflow-x-auto gap-3 pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 md:gap-3.5 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {displayCategories.map((cat, idx) => (
            <motion.button
              key={cat.id}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03, duration: 0.3 }}
              className="group bg-white dark:bg-card border border-stone-200/70 dark:border-border/60 rounded-2xl p-2 sm:p-2.5 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200 flex flex-col items-center cursor-pointer w-[76px] min-w-[76px] md:w-full shrink-0 snap-center"
              onClick={() => navigate('products', { category: cat.slug })}
            >
              {/* Normalized Fixed Image Canvas */}
              <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-900/40 p-2 mb-1.5 flex items-center justify-center">
                {/* Emoji fallback sits behind: visible if the image is missing or fails */}
                <div className="absolute inset-0 flex items-center justify-center bg-emerald-100 text-2xl">
                  🍽️
                </div>
                {cat.image &&
                  (cat.image.startsWith('/') ? (
                    // Local art renders natively — no image-optimizer dependency.
                    <img
                      src={cat.image}
                      alt={cat.name}
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                  ) : (
                    <Image
                      src={cat.image}
                      alt={cat.name}
                      fill
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                      sizes="80px"
                      onError={(e) => {
                        const t = e.currentTarget as HTMLImageElement
                        t.style.display = 'none'
                      }}
                    />
                  ))}
              </div>

              {/* 1-Line Clean Category Title */}
              <h3 className="font-bold text-xs text-center line-clamp-2 text-foreground group-hover:text-amber-600 transition-colors w-full">
                {cat.name}
              </h3>
            </motion.button>
          ))}
        </div>
      </div>
    </section>
  )
}

// ── Deal of the Day Section ──
// Single featured product with a live HH:MM:SS countdown until midnight.
// Highlights the highest-discount product from `discountProducts`, falling back
// to the first featured product when no discounted products are available.
function DealOfTheDaySection({ product, navigate }: {
  product: Product
  navigate: (page: PageName, params?: Record<string, unknown>) => void
}) {
  const addToCart = useAppStore((s) => s.addToCart)
  const [timeLeft, setTimeLeft] = useState({ hours: 0, minutes: 0, seconds: 0 })
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState(false)

  // Deterministic "X% claimed" demo value (60–90%) derived from the product
  // id — identical on server and client, so SSR hydration can never
  // mismatch. (Math.random() here previously produced a different value
  // during hydration and broke the page with a React hydration error.)
  const claimedPct = useMemo(() => {
    let h = 0
    for (let i = 0; i < product.id.length; i++) {
      h = (h * 31 + product.id.charCodeAt(i)) >>> 0
    }
    return 60 + (h % 31)
  }, [product.id])

  // Live countdown — tick every second until 23:59:59.999 today
  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date()
      const end = new Date()
      end.setHours(23, 59, 59, 999)
      const diff = Math.max(end.getTime() - now.getTime(), 0)
      setTimeLeft({
        hours: Math.floor(diff / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
      })
    }
    updateCountdown()
    const timer = setInterval(updateCountdown, 1000)
    return () => clearInterval(timer)
  }, [])

  const hasDiscount =
    product.discountPrice != null && product.discountPrice < product.price
  const discountPercent = hasDiscount
    ? Math.round(((product.price - product.discountPrice!) / product.price) * 100)
    : 0
  const effectivePrice = hasDiscount ? product.discountPrice! : product.price
  const savingsAmount = hasDiscount ? product.price - product.discountPrice! : 0
  const imageUrl = product.images?.[0]?.url || '/placeholder.png'
  const outOfStock = product.stock <= 0
  const pad = (n: number) => n.toString().padStart(2, '0')

  const handleAddToCart = async () => {
    if (adding || outOfStock) return
    setAdding(true)
    try {
      await addToCart({
        productId: product.id,
        productName: product.name,
        price: product.price,
        discountPrice: product.discountPrice,
        quantity: 1,
        unit: product.unit,
        image: imageUrl,
        stock: product.stock,
      })
      setAdded(true)
      setTimeout(() => setAdded(false), 1500)
    } finally {
      setAdding(false)
    }
  }

  const countdownUnits = [
    { label: 'Hours', value: pad(timeLeft.hours) },
    { label: 'Min', value: pad(timeLeft.minutes) },
    { label: 'Sec', value: pad(timeLeft.seconds) },
  ]

  return (
    <section className="py-8 md:py-10 bg-white">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        <AnimatedSection>
          <div className="relative rounded-3xl overflow-hidden border border-amber-200 bg-gradient-to-br from-amber-50 via-orange-50 to-amber-50 shadow-sm">
            {/* Decorative dotted pattern background */}
            <div
              className="absolute inset-0 opacity-30 pointer-events-none"
              style={{
                backgroundImage: `radial-gradient(circle at 2px 2px, rgba(245,158,11,0.18) 1px, transparent 0)`,
                backgroundSize: '24px 24px',
              }}
            />
            {/* Floating decorative blobs */}
            <div className="absolute top-0 right-0 w-48 h-48 bg-amber-200/40 rounded-full -translate-y-1/3 translate-x-1/3 blur-2xl pointer-events-none" />
            <div className="absolute bottom-0 left-1/4 w-32 h-32 bg-orange-200/40 rounded-full translate-y-1/2 blur-2xl pointer-events-none" />

            <div className="relative grid md:grid-cols-2 gap-6 md:gap-10 p-5 md:p-10 items-center">
              {/* ── Left column: Product image with discount badge ── */}
              <div className="relative">
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.5, ease: 'easeOut' }}
                  className="relative aspect-square w-full max-w-sm mx-auto rounded-2xl overflow-hidden bg-white shadow-xl ring-1 ring-amber-100"
                >
                  {imageUrl.startsWith('/') ? (
                    // Local art renders natively — no image-optimizer dependency.
                    <img
                      src={imageUrl}
                      alt={product.name}
                      className="absolute inset-0 h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none'
                      }}
                    />
                  ) : (
                    <Image
                      src={imageUrl}
                      alt={product.name}
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, 50vw"
                    />
                  )}
                  {/* Discount badge overlay */}
                  {hasDiscount && (
                    <div className="absolute top-3 left-3 bg-gradient-to-br from-amber-500 to-orange-600 text-white font-bold text-sm px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1">
                      <Flame className="h-3.5 w-3.5" />
                      {discountPercent}% OFF
                    </div>
                  )}
                  {/* Featured ribbon */}
                  <div className="absolute top-3 right-3 bg-emerald-700 text-white text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full shadow-md">
                    Featured
                  </div>
                </motion.div>
              </div>

              {/* ── Right column: Details + countdown + CTAs ── */}
              <div className="flex flex-col gap-4">
                {/* "DEAL OF THE DAY" label */}
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1, duration: 0.5 }}
                  className="inline-flex items-center gap-1.5 self-start bg-amber-100 px-3 py-1 rounded-full"
                >
                  <Zap className="h-4 w-4 fill-amber-500 text-amber-500" />
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                    Deal of the Day
                  </span>
                </motion.div>

                {/* Product name + short description */}
                <div>
                  <h2 className="text-2xl md:text-3xl font-bold text-foreground leading-tight">
                    {product.name}
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1 line-clamp-1">
                    {product.shortDescription ||
                      'Limited-time offer on this authentic Bangladeshi favorite.'}
                  </p>
                </div>

                {/* Price block */}
                <div className="flex flex-wrap items-end gap-3">
                  <span className="text-3xl md:text-4xl font-extrabold text-amber-600">
                    ৳{effectivePrice.toLocaleString()}
                  </span>
                  {hasDiscount && (
                    <>
                      <span className="text-lg text-muted-foreground line-through">
                        ৳{product.price.toLocaleString()}
                      </span>
                      <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 font-semibold text-xs">
                        Save ৳{savingsAmount.toLocaleString()}
                      </Badge>
                    </>
                  )}
                </div>

                {/* Countdown timer (HH:MM:SS) */}
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 text-amber-700">
                    <Clock className="h-4 w-4" />
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Ends in
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {countdownUnits.map((unit, idx) => (
                      <div key={unit.label} className="flex items-center gap-2">
                        <div className="flex flex-col items-center">
                          <div className="bg-amber-700 text-white rounded-lg px-3 py-2 min-w-[56px] text-center text-2xl font-bold tabular-nums shadow-md">
                            {unit.value}
                          </div>
                          <span className="text-[10px] text-muted-foreground mt-1 font-medium uppercase tracking-wide">
                            {unit.label}
                          </span>
                        </div>
                        {idx < countdownUnits.length - 1 && (
                          <span className="text-2xl font-bold text-amber-700 -mt-4">:</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Stock progress bar */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-muted-foreground font-medium">Stock status</span>
                    <span className="font-semibold text-amber-700">
                      {claimedPct}% claimed
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-amber-100 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${claimedPct}%` }}
                      transition={{ duration: 1, ease: 'easeOut' }}
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500"
                    />
                  </div>
                </div>

                {/* CTA buttons */}
                <div className="flex flex-col sm:flex-row gap-3 mt-2">
                  <Button
                    size="lg"
                    onClick={handleAddToCart}
                    disabled={adding || outOfStock}
                    className="h-12 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold gap-2 sm:flex-1 shadow-md disabled:opacity-60"
                  >
                    {adding ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Adding...
                      </>
                    ) : added ? (
                      <>
                        <Check className="h-4 w-4" />
                        Added to Cart
                      </>
                    ) : (
                      <>
                        <ShoppingCart className="h-4 w-4" />
                        {outOfStock ? 'Out of Stock' : 'Add to Cart'}
                      </>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="lg"
                    onClick={() => navigate('product-detail', { id: product.id, slug: product.slug })}
                    className="h-12 rounded-xl border border-amber-200 text-amber-800 hover:bg-amber-50 hover:text-amber-900 font-semibold gap-2"
                  >
                    View Details
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </AnimatedSection>
      </div>
    </section>
  )
}

// ── Flash Sale Section ──
function FlashSaleSection({ products, navigate, siteConfig }: {
  products: Product[]
  navigate: (page: import('@/lib/store').PageName, params?: Record<string, unknown>) => void
  siteConfig: import('@/lib/store').SiteConfig | null
}) {
  const scrollRef = useRef<HTMLDivElement>(null)

  let flashConfig = { enabled: true, title: 'Flash Sale', subtitle: 'Today', endDate: '' }
  if (siteConfig?.flash_sale) {
    try {
      flashConfig = { ...flashConfig, ...JSON.parse(siteConfig.flash_sale) }
    } catch(e) {}
  }

  if (!flashConfig.enabled) return null
  if (products.length === 0) return null
  if (flashConfig.endDate && new Date(flashConfig.endDate) < new Date()) return null

  const flashSaleTitle = flashConfig.title
  const flashSaleSubtitle = flashConfig.subtitle

  return (
    <section className="py-6 bg-emerald-900 text-white relative overflow-hidden">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Compact single-row header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold text-white">{flashSaleTitle}</h2>
            <div className="flex items-center gap-1 bg-white/10 rounded-full px-2 py-0.5">
              <Clock className="h-3 w-3 text-amber-300" />
              <FlashSaleCountdown endDate={flashConfig.endDate} />
            </div>
          </div>
          <button
            onClick={() => navigate('products')}
            className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-0.5"
          >
            View All <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Horizontal scroll product cards */}
        <div
          ref={scrollRef}
          className="flex gap-3 overflow-x-auto pb-3 snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {products.slice(0, 8).map((product) => (
            <div
              key={product.id}
              className="min-w-[155px] sm:min-w-[175px] snap-start flex-shrink-0"
            >
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ── Top Selling Products Section (Matching Reference Image 1) ──
function BestSellersSection({ products, navigate }: {
  products: Product[]
  navigate: (page: PageName, params?: Record<string, unknown>) => void
}) {
  const addToCart = useAppStore((s) => s.addToCart)
  const [loadingId, setLoadingId] = useState<string | null>(null)

  if (products.length === 0) return null

  return (
    <AnimatedSection className="py-6 md:py-8 bg-stone-50">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader title="Top Picks" onViewAll={() => navigate('products')} />

        {/* 2-Column Grid of Horizontal Featured Cards (Reference Image 1) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
          {products.slice(0, 4).map((p) => {
            const hasDiscount = p.discountPrice != null && p.discountPrice < p.price
            const effectivePrice = hasDiscount ? p.discountPrice! : p.price
            const savingsAmount = hasDiscount ? p.price - p.discountPrice! : 0
            const imageUrl = p.images?.[0]?.url || '/placeholder.png'
            const outOfStock = p.stock <= 0

            return (
              <motion.div
                key={p.id}
                whileHover={{ y: -3 }}
                className="relative bg-white dark:bg-card rounded-2xl p-4 shadow-sm border border-stone-200/80 dark:border-border/60 flex flex-col sm:flex-row items-center gap-4 transition-all hover:shadow-md cursor-pointer group"
                onClick={() => navigate('product-detail', { id: p.id, slug: p.slug })}
              >
                {/* Top-Right Badge: Best Selling */}
                <div className="absolute top-3 right-3 z-10">
                  <span className="inline-flex items-center gap-1 bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-sm">
                    Featured
                  </span>
                </div>

                {/* Left: Product Image */}
                <div className="relative size-36 sm:size-40 shrink-0 bg-slate-50 dark:bg-slate-900/40 rounded-xl overflow-hidden p-2">
                  <Image
                    src={imageUrl}
                    alt={p.name}
                    fill
                    className="object-contain p-1 transition-transform duration-500 group-hover:scale-105"
                    sizes="160px"
                  />
                </div>

                {/* Right: Info + Price + Dual Buttons */}
                <div className="flex-1 min-w-0 space-y-2 text-left w-full">
                  <h3 className="font-bold text-base md:text-lg text-foreground line-clamp-1 group-hover:text-amber-600 transition-colors">
                    {p.name}
                  </h3>

                  {/* Price & Savings Badge */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xl font-extrabold text-amber-600">
                      ৳{effectivePrice.toLocaleString()}
                    </span>
                    {hasDiscount && (
                      <span className="text-sm text-muted-foreground line-through decoration-muted-foreground">
                        ৳{p.price.toLocaleString()}
                      </span>
                    )}
                  </div>
                  {hasDiscount && (
                    <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-100 text-[10px] font-bold">
                      Save ৳{savingsAmount.toLocaleString()}
                    </span>
                  )}

                  {/* Dual Action Buttons */}
                  <div className="flex items-center gap-2 pt-2" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={outOfStock || loadingId === p.id}
                      className="h-9 px-3 text-xs font-bold rounded-xl border-amber-500 text-amber-600 hover:bg-amber-50 gap-1.5 flex-1"
                      onClick={async () => {
                        setLoadingId(p.id)
                        try {
                          await addToCart({
                            productId: p.id,
                            productName: p.name,
                            price: p.price,
                            discountPrice: p.discountPrice,
                            quantity: 1,
                            unit: p.unit,
                            image: imageUrl,
                            stock: p.stock,
                          })
                        } finally {
                          setLoadingId(null)
                        }
                      }}
                    >
                      <ShoppingCart className="size-3.5 text-amber-500" />
                      Add to Cart
                    </Button>
                    <Button
                      size="sm"
                      disabled={outOfStock || loadingId === p.id}
                      className="h-9 px-4 text-xs font-bold rounded-xl bg-amber-500 hover:bg-amber-600 text-white shadow-sm gap-1.5 flex-1"
                      onClick={async () => {
                        setLoadingId(p.id)
                        try {
                          useAppStore.getState().buyNow({
                            productId: p.id,
                            productName: p.name,
                            price: p.price,
                            discountPrice: p.discountPrice,
                            quantity: 1,
                            unit: p.unit,
                            image: imageUrl,
                            stock: p.stock,
                          })
                        } finally {
                          setLoadingId(null)
                        }
                      }}
                    >
                      <ShoppingCart className="size-3.5" />
                      Buy Now
                    </Button>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </AnimatedSection>
  )
}

// ── New Arrivals Section ──
function NewArrivalsSection({ products, navigate }: {
  products: Product[]
  navigate: (page: PageName, params?: Record<string, unknown>) => void
}) {
  if (products.length === 0) return null

  return (
    <AnimatedSection className="py-6 md:py-8 bg-white">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader title="New Arrivals" onViewAll={() => navigate('products')} />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 lg:gap-6">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </div>
    </AnimatedSection>
  )
}

// ── Recently Viewed Section ──
// Uses a neutral slate accent (not emerald/amber) to distinguish from
// Featured (emerald) and New Arrivals (amber). Powered by localStorage
// via the Zustand persist store.
function RecentlyViewedSection({ products, navigate }: {
  products: Product[]
  navigate: (page: PageName, params?: Record<string, unknown>) => void
}) {
  if (products.length === 0) return null

  return (
    <AnimatedSection className="py-6 md:py-8 bg-stone-50">
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
        <SectionHeader title="Recently Viewed" onViewAll={() => navigate('products')} />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 lg:gap-6">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </div>
    </AnimatedSection>
  )
}

// ── Loading Skeleton ──
function HomeLoadingSkeleton() {
  return (
    <div className="space-y-0">
      {/* Announcement bar skeleton */}
      <Skeleton className="h-9 w-full rounded-none" />
      {/* Hero skeleton — mirrors the real hero's responsive heights */}
      <Skeleton className="h-52 sm:h-72 md:h-[400px] lg:h-[480px] w-full rounded-none" />
      {/* Category skeleton */}
      <div className="py-14">
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex gap-5 overflow-hidden">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex flex-col items-center gap-2 shrink-0">
                <Skeleton className="h-20 w-20 md:h-24 md:w-24 rounded-2xl" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        </div>
      </div>
      {/* Flash sale skeleton */}
      <Skeleton className="h-72 w-full rounded-none" />
      {/* Products skeleton — mirrors the real grid (2/3/5/6 cols) */}
      <div className="py-14">
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 lg:gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-72 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Customer review carousel ──
type CustomerReview = {
  id: string
  productId: string
  comment?: string
  rating: number
  isApproved?: boolean
  isVerified?: boolean
  user?: { name?: string }
}

const sampleReviewCards = [
  { id: 'sample-1', name: 'নমুনা ১', comment: 'পণ্যের স্বাদ ও মান সম্পর্কে আপনার অভিজ্ঞতা এখানে দেখা যাবে।' },
  { id: 'sample-2', name: 'নমুনা ২', comment: 'প্যাকেজিং ও ডেলিভারির অভিজ্ঞতা সম্পর্কে গ্রাহকের মন্তব্য এখানে থাকবে।' },
  { id: 'sample-3', name: 'নমুনা ৩', comment: 'অর্ডার করার অভিজ্ঞতা ও পরামর্শ এখানে দেখা যাবে।' },
]

function CustomerReviewsSection({ products }: { products: Product[] }) {
  const [reviews, setReviews] = useState<CustomerReview[]>([])
  const [loaded, setLoaded] = useState(false)
  const rail = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })
  useEffect(() => {
    let active = true
    fetch('/api/reviews?isApproved=true&limit=24')
      .then(r => r.ok ? r.json() : [])
      .then(value => { if (active) setReviews(extractItems<CustomerReview>(value)) })
      .catch(() => {})
      .finally(() => { if (active) setLoaded(true) })
    return () => { active = false }
  }, [])

  const activeIds = new Set(products.map(p => p.id))
  const real = reviews.filter(r => r.isApproved === true && activeIds.has(r.productId) && typeof r.comment === 'string' && r.comment.trim().length > 0)
  const sample = real.length === 0
  const cards = sample ? sampleReviewCards.map(r => ({ ...r, rating: 0, verified: false })) :
    real.map(r => ({ id: r.id, name: r.user?.name?.trim() || 'গ্রাহক', comment: r.comment!, rating: Math.max(0, Math.min(5, Math.round(r.rating))), verified: r.isVerified === true }))
  const measure = () => {
    const el = rail.current
    if (el) setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 })
  }
  useEffect(() => {
    measure()
    const observer = new ResizeObserver(measure)
    if (rail.current) observer.observe(rail.current)
    return () => observer.disconnect()
  }, [cards.length])
  const move = (direction: number) => {
    if (!rail.current) return
    const first = rail.current.firstElementChild
    const width = first?.getBoundingClientRect().width ?? rail.current.clientWidth
    rail.current.scrollBy({ left: direction * (width + 16), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  return (
    <section className="bg-white py-9 sm:py-12" aria-label="গ্রাহকের রিভিউ">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">Customer reviews</p>
            <h2 className="mt-1 text-xl font-bold text-stone-900 sm:text-2xl">গ্রাহকের মতামত</h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">{sample ? 'এগুলো শুধু নমুনা কার্ড — প্রকৃত গ্রাহকের রিভিউ নয়।' : 'আমাদের পণ্য নিয়ে প্রকাশিত গ্রাহক মতামত।'}</p>
          </div>
          {cards.length > 1 && <div className="flex gap-2">
            <button type="button" aria-label="Previous review" disabled={edges.start} onClick={() => move(-1)} className="disabled:opacity-40 disabled:cursor-not-allowed flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 text-emerald-800 transition hover:border-emerald-600 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-600"><ChevronLeft className="size-5" /></button>
            <button type="button" aria-label="Next review" disabled={edges.end} onClick={() => move(1)} className="disabled:opacity-40 disabled:cursor-not-allowed flex h-10 w-10 items-center justify-center rounded-full border border-stone-200 text-emerald-800 transition hover:border-emerald-600 hover:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-600"><ChevronRight className="size-5" /></button>
          </div>}
        </div>
        <div ref={rail} onScroll={measure} className="flex flex-nowrap gap-4 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:thin] [scrollbar-color:#cbd5c6_transparent]" aria-label="Review carousel" tabIndex={0}>
          {cards.map(r => <article key={r.id} className="flex min-h-[176px] w-full shrink-0 snap-start flex-col justify-between rounded-xl border border-stone-200 bg-stone-50/40 p-5 sm:w-[calc((100%_-_1rem)/2)]">
            <div>
              {sample ? <span className="inline-flex rounded-full bg-stone-200 px-2.5 py-1 text-xs font-semibold text-stone-700">Sample Review · নমুনা</span> :
                <div className="flex gap-1" aria-label={r.rating + ' out of 5 stars'}>{Array.from({length:5}, (_,i) => <Star key={i} className={i<r.rating ? 'size-4 fill-amber-400 text-amber-500' : 'size-4 text-stone-300'} />)}</div>}
              <p className="mt-3 text-sm leading-relaxed text-stone-800 line-clamp-4">{r.comment}</p>
            </div>
            <div className="mt-4 flex items-center gap-2.5 border-t border-stone-200 pt-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">{r.name.slice(0,1)}</div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-stone-900">{r.name}</p>
                <p className="text-xs text-stone-600">{sample ? 'শুধু ডিজাইনের উদাহরণ' : r.verified ? 'Verified purchase' : 'গ্রাহক মতামত'}</p>
              </div>
            </div>
          </article>)}
        </div>
        {!loaded && <p className="sr-only" role="status">Loading customer reviews</p>}
      </div>
    </section>
  )
}

function FAQSection() {
  const { siteConfig, navigate } = useAppStore()
  const base = siteConfig?.shippingCharge ?? defaultShippingSettings.shippingCharge
  const extra = siteConfig?.additionalKgCharge ?? defaultShippingSettings.additionalKgCharge
  const threshold = siteConfig?.freeShippingThreshold ?? defaultShippingSettings.freeShippingThreshold
  const taka = (amount: number) => '৳' + amount.toLocaleString('bn-BD')
  const faqs = [
    { q: 'বাংলাদেশের কোথায় ডেলিভারি করা হয়?', a: 'বাংলাদেশের যেকোনো জেলায় ডেলিভারি করা হয়। সম্ভাব্য সময় ও মোট খরচ চেকআউটে দেখানো হয়।' },
    { q: 'ডেলিভারি চার্জ কত?', a: 'প্রথম ১ কেজিতে ' + taka(base) + ', পরবর্তী প্রতি অতিরিক্ত কেজিতে ' + taka(extra) + '।' + (threshold > 0 ? ' পণ্যমূল্য ' + taka(threshold) + ' বা বেশি হলে ডেলিভারি ফ্রি।' : '') },
    { q: 'কীভাবে অর্ডার ও পেমেন্ট করব?', a: (siteConfig?.enableCod ?? true) ? 'পণ্য কার্টে যোগ করে ঠিকানা লিখুন। Cash on Delivery বেছে অর্ডার করলে পণ্য হাতে পাওয়ার সময় মূল্য দিতে পারবেন।' : 'পণ্য কার্টে যোগ করে ঠিকানা লিখুন এবং চেকআউটে উপলভ্য পেমেন্ট পদ্ধতি বেছে নিন।' },
    { q: 'অর্ডারের অবস্থা বা কোনো সমস্যা হলে কী করব?', a: 'Track Order থেকে অর্ডারের অবস্থা দেখুন। ডেলিভারি বা পণ্যের সমস্যা হলে আমাদের যোগাযোগ পেজের ফোন বা ইমেইলে জানান।' },
  ]
  return (
    <section className="border-t border-stone-200 bg-stone-50 py-9 sm:py-12">
      <div className="mx-auto grid w-full max-w-[1280px] gap-5 px-4 sm:px-6 lg:grid-cols-[minmax(230px,1fr)_minmax(0,2fr)] lg:gap-10 lg:px-8">
        <div className="max-w-sm">
          <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">FAQ</p>
          <h2 className="mt-1 text-xl font-bold text-stone-900 sm:text-2xl">সাধারণ প্রশ্ন ও উত্তর</h2>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">অর্ডার, ডেলিভারি ও পেমেন্টের প্রয়োজনীয় তথ্য এক জায়গায়।</p>
          <button type="button" onClick={() => navigate('contact')} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 focus-visible:ring-2 focus-visible:ring-emerald-600">যোগাযোগ করুন <ArrowRight className="size-4" /></button>
        </div>
        <div className="space-y-2.5">
          {faqs.map((faq,i) => <details key={faq.q} className="group rounded-xl border border-stone-200 bg-white" open={i === 0 ? true : undefined}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-semibold text-stone-900 focus-visible:ring-2 focus-visible:ring-emerald-600 sm:text-base [&::-webkit-details-marker]:hidden">
              {faq.q}<ChevronDown className="size-4 shrink-0 text-emerald-700 transition-transform group-open:rotate-180" />
            </summary>
            <p className="border-t border-stone-100 px-4 py-3 text-sm leading-relaxed text-stone-700">{faq.a}</p>
          </details>)}
        </div>
      </div>
    </section>
  )
}

// ── Main Component ──
export default function HomePage({ initialData }: { initialData?: HomeInitialData }) {
  // Server-provided seed (RSC fetch) — when present, the initial client
  // fetch waterfall is skipped entirely: sections render immediately from
  // the same data that is already in the server-rendered HTML.
  const seeded = Boolean(initialData)
  const seedProducts = initialData?.products ?? []

  const [allFetchedProducts, setAllFetchedProducts] = useState<Product[]>(seedProducts)
  const { navigate, setSearchQuery, siteConfig } = useAppStore()
  const recentlyViewed = useAppStore((s) => s.recentlyViewed || [])
  const [heroBanners, setHeroBanners] = useState<Banner[]>(initialData?.banners ?? [])
  const [categories, setCategories] = useState<Category[]>(initialData?.categories ?? [])
  const [discountProducts, setDiscountProducts] = useState<Product[]>(() =>
    seeded ? seedProducts.filter((p) => p.discountPrice != null && p.discountPrice < p.price) : []
  )
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>(() =>
    seeded ? seedProducts.filter((p) => p.isFeatured || p.status === 'active').slice(0, 8) : []
  )
  // Respect the existing admin-managed category display order. Product
  // selection remains editable with the existing Featured / Best Seller flags.
  const bestSellers = useMemo(() => {
    const categoryOrder = new Map(categories.map((category, index) => [category.slug, index]))
    const rank = (product: Product) => categoryOrder.get(product.category?.slug ?? '') ?? Number.MAX_SAFE_INTEGER
    return allFetchedProducts
      .filter((product) => product.isFeatured || product.isBestSeller)
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, 8)
  }, [allFetchedProducts, categories])
  const [newArrivals, setNewArrivals] = useState<Product[]>(() =>
    seeded ? seedProducts.filter((p) => p.isNewArrival).slice(0, 8) : []
  )
  const [loading, setLoading] = useState(!seeded)

  useEffect(() => {
    if (seeded) return // server data already seeded every section
    async function loadAll() {
      try {
        const [bannersRes, catsRes, prodsRes] = await Promise.all([
          fetch('/api/banners'),
          fetch('/api/categories?showInHome=true'),
          fetch('/api/products?limit=50'),
        ])

        if (bannersRes.ok) {
          const bData = await bannersRes.json()
          setHeroBanners(extractItems<Banner>(bData))
        }
        if (catsRes.ok) {
          const cData = await catsRes.json()
          setCategories(extractItems<Category>(cData))
        }
        if (prodsRes.ok) {
          const pData = await prodsRes.json()
          const allProds = extractItems<Product>(pData)
          setAllFetchedProducts(allProds)

          setFeaturedProducts(allProds.filter((p) => p.isFeatured || p.status === 'active').slice(0, 8))
          setDiscountProducts(allProds.filter((p) => p.discountPrice != null && p.discountPrice < p.price))
          setNewArrivals(allProds.filter((p) => p.isNewArrival).slice(0, 8))
        }
      } catch (error) {
        console.error('Failed to load homepage data:', error)
      } finally {
        setLoading(false)
      }
    }
    loadAll()
  }, [seeded])

  const flashSaleProducts = useMemo(() => {
    if (allFetchedProducts.length === 0) return []
    let flashSaleProds: Product[] = [];
    if (siteConfig?.flash_sale) {
      try {
        const flashConfig = JSON.parse(siteConfig.flash_sale);
        if (flashConfig.enabled && flashConfig.productIds?.length > 0) {
          flashSaleProds = flashConfig.productIds
            .map((id: string) => allFetchedProducts.find(p => p.id === id))
            .filter(Boolean) as Product[];
        }
      } catch (e) {}
    } else {
      // No legacy fallback
      flashSaleProds = [];
    }
    return flashSaleProds
  }, [allFetchedProducts, siteConfig?.flash_sale]);

  const handleSearchSubmit = (query: string) => {
    setSearchQuery(query)
    navigate('products')
  }

  const dealProduct = useMemo<Product | null>(() => {
    if (discountProducts.length > 0) {
      const discountPct = (p: Product) =>
        p.discountPrice != null && p.discountPrice < p.price
          ? (p.price - p.discountPrice) / p.price
          : 0
      return [...discountProducts].sort(
        (a, b) => discountPct(b) - discountPct(a)
      )[0]
    }
    return null
  }, [discountProducts])

  if (loading) {
    return <HomeLoadingSkeleton />
  }

  return (
    <div className="min-h-screen bg-white text-foreground">
      {/* ── 1. Hero Banner Carousel ── */}
      <HeroBannerCarousel banners={heroBanners} navigate={navigate} />

      {/* ── 4. Featured Categories (Large Premium Cards, Bengali Primary) ── */}
      <CategorySection categories={categories} navigate={navigate} />

      {/* ── 5. Flash Sale (Elegantly Redesigned Dark Forest Theme) ── */}
      {flashSaleProducts.length > 0 && (
        <FlashSaleSection products={flashSaleProducts} navigate={navigate} siteConfig={siteConfig} />
      )}

      {/* ── 6. Featured Products ── */}
      {featuredProducts.length > 0 && (
        <AnimatedSection className="py-6 md:py-8 bg-white">
          <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8">
            <SectionHeader title="Featured Products" onViewAll={() => navigate('products')} />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 lg:gap-6">
              {featuredProducts.map((p: Product) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </AnimatedSection>
      )}

      {/* ── 7. Best Sellers ── */}
      <BestSellersSection products={bestSellers} navigate={navigate} />

      {/* ── 8. Deal of the Day ── */}
      {dealProduct && (
        <DealOfTheDaySection product={dealProduct} navigate={navigate} />
      )}

      <CustomerReviewsSection products={allFetchedProducts} />
      <FAQSection />
    </div>
  )
}
