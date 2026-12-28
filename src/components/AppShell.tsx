'use client'

import { useEffect, useLayoutEffect, useState, lazy, Suspense } from 'react'
import { useAppStore, type PageName } from '@/lib/store'
import { toast } from 'sonner'

// Eagerly load HomePage for instant first paint
import HomePage from '@/components/pages/HomePage'
import type { HomeInitialData } from '@/lib/home-data'
import type { ProductDetailInitialData } from '@/components/pages/ProductDetailPage'

// Lazy-loaded Customer Pages (code splitting)
const ProductsPage = lazy(() => import('@/components/pages/ProductsPage'))
const ProductDetailPage = lazy(() => import('@/components/pages/ProductDetailPage'))
const CartPage = lazy(() => import('@/components/pages/CartPage'))
const CheckoutPage = lazy(() => import('@/components/pages/CheckoutPage'))
const LoginPage = lazy(() => import('@/components/pages/LoginPage'))
const RegisterPage = lazy(() => import('@/components/pages/RegisterPage'))
const ForgotPasswordPage = lazy(() => import('@/components/pages/ForgotPasswordPage'))
const ProfilePage = lazy(() => import('@/components/pages/ProfilePage'))
const OrdersPage = lazy(() => import('@/components/pages/OrdersPage'))
const OrderDetailPage = lazy(() => import('@/components/pages/OrderDetailPage'))
const OrderConfirmationPage = lazy(() => import('@/components/pages/OrderConfirmationPage'))
const OrderTrackingPage = lazy(() => import('@/components/pages/OrderTrackingPage'))
const WishlistPage = lazy(() => import('@/components/pages/WishlistPage'))
const ContactPage = lazy(() => import('@/components/pages/ContactPage'))
const TermsPage = lazy(() => import('@/components/pages/TermsPage'))
const PrivacyPage = lazy(() => import('@/components/pages/PrivacyPage'))
const ReturnPolicyPage = lazy(() => import('@/components/pages/ReturnPolicyPage'))
const DeliveryPolicyPage = lazy(() => import('@/components/pages/DeliveryPolicyPage'))
const PolicyPage = lazy(() => import('@/components/pages/PolicyPage'))

// Lazy-loaded Admin Pages (heavy deps loaded on demand)
const AdminDashboardPage = lazy(() => import('@/components/pages/AdminDashboardPage'))
const AdminFlashSalePage = lazy(() => import('@/components/pages/admin/AdminFlashSalePage'))

// Layout
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'

// Shared
import CartSidebar from '@/components/shared/CartSidebar'
import MobileCartBar from '@/components/shared/MobileCartBar'
import QuickViewModal from '@/components/shared/QuickViewModal'
import OrderTrackingModal from '@/components/shared/OrderTrackingModal'

// Loading fallback for lazy-loaded pages
const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <div className="flex flex-col items-center gap-4">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      <p className="text-muted-foreground text-sm">Loading...</p>
    </div>
  </div>
)

const adminPages = new Set<PageName>([
  'admin-dashboard',
  'admin-flash-sale',
  'admin-products',
  'admin-orders',
  'admin-payments',
  'admin-customers',
  'admin-reviews',
  'admin-coupons',
  'admin-banners',
  'admin-policy-pages',
  'admin-settings',
  'admin-media',
  'admin-categories',
  'admin-contact-messages',
])

function CustomerPageRenderer({ initialData, productData }: { initialData?: HomeInitialData; productData?: ProductDetailInitialData }) {
  const currentPage = useAppStore((s) => s.currentPage)

  const params = useAppStore(s => s.pageParams)
  switch (currentPage) {
    case 'home':
      return <HomePage initialData={initialData} />
    case 'products':
      return <Suspense fallback={<PageLoader />}><ProductsPage key={JSON.stringify([params.category,params.sort,params.search])} /></Suspense>
    case 'product-detail':
      return <Suspense fallback={<PageLoader />}><ProductDetailPage key={String(params.id)} initialData={productData} /></Suspense>
    case 'cart':
      return <Suspense fallback={<PageLoader />}><CartPage /></Suspense>
    case 'checkout':
      return <Suspense fallback={<PageLoader />}><CheckoutPage /></Suspense>
    case 'login':
      return <Suspense fallback={<PageLoader />}><LoginPage /></Suspense>
    case 'register':
      return <Suspense fallback={<PageLoader />}><RegisterPage /></Suspense>
    case 'forgot-password':
      return <Suspense fallback={<PageLoader />}><ForgotPasswordPage /></Suspense>
    case 'profile':
      return <Suspense fallback={<PageLoader />}><ProfilePage /></Suspense>
    case 'orders':
      return <Suspense fallback={<PageLoader />}><OrdersPage /></Suspense>
    case 'order-detail':
      return <Suspense fallback={<PageLoader />}><OrderDetailPage /></Suspense>
    case 'order-confirmation':
      return <Suspense fallback={<PageLoader />}><OrderConfirmationPage /></Suspense>
    case 'order-tracking':
      return <Suspense fallback={<PageLoader />}><OrderTrackingPage /></Suspense>
    case 'wishlist':
      return <Suspense fallback={<PageLoader />}><WishlistPage /></Suspense>
    case 'contact':
      return <Suspense fallback={<PageLoader />}><ContactPage /></Suspense>
    case 'terms':
      return <Suspense fallback={<PageLoader />}><TermsPage /></Suspense>
    case 'privacy':
      return <Suspense fallback={<PageLoader />}><PrivacyPage /></Suspense>
    case 'return-policy':
      return <Suspense fallback={<PageLoader />}><ReturnPolicyPage /></Suspense>
    case 'delivery-policy':
      return <Suspense fallback={<PageLoader />}><DeliveryPolicyPage /></Suspense>
    case 'policy':
      return <Suspense fallback={<PageLoader />}><PolicyPage /></Suspense>
    default:
      return <HomePage initialData={initialData} />
  }
}

export default function AppShell({ initialData, initialProduct, productData }: { initialData?: HomeInitialData; initialProduct?: { id: string; slug: string }; productData?: ProductDetailInitialData }) {
  const [routeReady, setRouteReady] = useState(!initialProduct)
  useLayoutEffect(() => {
    if (initialProduct) {
      useAppStore.setState({ currentPage: 'product-detail', pageParams: initialProduct })
      setRouteReady(true)
      return
    }
    const previous = window.history.state?.kkCatalogNavigation
    if (previous && previous.page !== 'product-detail') {
      useAppStore.setState({ currentPage: previous.page, pageParams: previous.params ?? {} })
    } else if (useAppStore.getState().currentPage === 'product-detail') {
      useAppStore.setState({ currentPage: 'home', pageParams: {} })
    }
  }, [initialProduct])

  const currentPage = useAppStore((s) => s.currentPage)
  const user = useAppStore((s) => s.user)
  const isAuthenticated = useAppStore((s) => s.isAuthenticated)
  const navigate = useAppStore((s) => s.navigate)
  const loadUser = useAppStore((s) => s.loadUser)
  const clearCart = useAppStore((s) => s.clearCart)
  const loadCart = useAppStore((s) => s.loadCart)
  const loadWishlist = useAppStore((s) => s.loadWishlist)
  const loadSiteConfig = useAppStore((s) => s.loadSiteConfig)

  // Load initial data after mount
  useEffect(() => {
    void loadSiteConfig()
    let active = true
    void loadUser().then(() => {
      if (active) {
        void loadCart()
        void loadWishlist()
      }
    })
    return () => { active = false }
  }, [loadUser, loadCart, loadWishlist, loadSiteConfig])

  // Handle SSLCommerz payment return
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const paymentStatus = params.get('payment')
    const orderId = params.get('orderId')

    if (paymentStatus && orderId && ['success','fail','failed','cancel','cancelled','pending'].includes(paymentStatus.toLowerCase())) {
      window.history.replaceState({}, '', '/')
      navigate('order-confirmation', {orderId})
    }
  }, [clearCart, navigate])

  useEffect(() => {
    if (routeReady && !initialProduct && adminPages.has(currentPage) && (user?.role !== 'admin' || !isAuthenticated)) {
      navigate('login')
    }
  }, [isAuthenticated, currentPage, navigate, user, routeReady, initialProduct])

  if (!routeReady) return <PageLoader />

  if (['cart','checkout','login','register','forgot-password','order-confirmation','order-tracking'].includes(currentPage)) {
    return <Suspense fallback={<PageLoader/>}><CustomerPageRenderer initialData={initialData} productData={productData}/></Suspense>
  }

  const isAdminPage = adminPages.has(currentPage)

  if (isAdminPage) {
    // UI gate only: the real check is server-side. Session validity comes
    // from the httpOnly auth_token cookie, not a persisted client token.
    if (user?.role !== 'admin' || !isAuthenticated) {
      return null
    }

    return (
      <div className="min-h-screen">
        <Suspense fallback={<PageLoader />}>
          <AdminDashboardPage />
        </Suspense>
        <QuickViewModal />
        <OrderTrackingModal />
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="flex items-center justify-center min-h-[60vh]">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          }
        >
          <CustomerPageRenderer initialData={initialData} productData={productData} />
        </Suspense>
      </main>
      <Footer />

      {/* Global overlays */}
      <CartSidebar />
      <MobileCartBar />
      <QuickViewModal />
      <OrderTrackingModal />
    </div>
  )
}
