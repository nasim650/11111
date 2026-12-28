'use client'

import { useEffect, useState } from 'react'
import { ArrowUp, ExternalLink, Facebook, Instagram, Mail, MapPin, Phone, Twitter, Youtube } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useAppStore, type PageName } from '@/lib/store'
import { extractItems } from '@/lib/api'

interface CategoryItem { id: string; name: string; slug: string }

export default function Footer() {
  const { siteConfig, navigate } = useAppStore()
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [showBackToTop, setShowBackToTop] = useState(false)

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 600)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    let active = true
    fetch('/api/categories?isActive=true&showInMenu=true&limit=20')
      .then(r => r.ok ? r.json() : [])
      .then(data => { if (active) setCategories(extractItems<CategoryItem>(data)) }).catch(() => {})
    return () => { active = false }
  }, [])

  const siteName = siteConfig?.siteName || 'Khati Khadyo'
  const phone = siteConfig?.phone?.trim() || ''
  const email = siteConfig?.email?.trim() || ''
  const address = siteConfig?.address?.trim() || ''
  const social = siteConfig?.socialLinks || {}
  const links: { label: string; page: PageName }[] = [
    { label: 'হোম', page: 'home' }, { label: 'সব পণ্য', page: 'products' },
    { label: 'অর্ডার ট্র্যাক করুন', page: 'order-tracking' }, { label: 'যোগাযোগ', page: 'contact' },
  ]
  const policies: { label: string; page: PageName }[] = [
    { label: 'Delivery Policy', page: 'delivery-policy' }, { label: 'Return Policy', page: 'return-policy' },
    { label: 'Terms & Conditions', page: 'terms' }, { label: 'Privacy Policy', page: 'privacy' },
  ]
  const socials = [
    { label: 'Facebook', url: social.facebook, icon: Facebook }, { label: 'Instagram', url: social.instagram, icon: Instagram },
    { label: 'Twitter', url: social.twitter, icon: Twitter }, { label: 'YouTube', url: social.youtube, icon: Youtube },
  ].filter(item => item.url && /^https:\/\//i.test(item.url))

  const linkClass = "inline-block rounded-sm py-1 text-left text-sm text-emerald-100 hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-amber-300"
  const columnTitle = "mb-3 border-b border-emerald-700 pb-2 text-[15px] font-semibold tracking-wide text-white"
  return (
    <footer className="mt-auto bg-[#103f32] text-emerald-50">
      <div className="mx-auto grid w-full max-w-[1280px] grid-cols-2 gap-x-5 gap-y-7 px-4 py-9 sm:px-6 md:grid-cols-[1.3fr_1fr_1fr] lg:grid-cols-[1.25fr_.8fr_.8fr_1.35fr] lg:gap-8 lg:px-8 lg:py-11">
        <div className="col-span-2 min-w-0 md:col-span-1">
          <div className="flex items-center gap-3">
            <img src={siteConfig?.logo || '/all_logo.png'} alt={siteName} className="h-12 w-12 shrink-0 rounded-full bg-white p-0.5 object-contain" />
            <div><p className="text-lg font-bold tracking-tight text-white">{siteName}</p><p className="text-sm font-medium text-amber-200">খাঁটি খাদ্য, খাঁটি স্বাদ</p></div>
          </div>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-emerald-100">{siteConfig?.description || 'বাংলাদেশের ঐতিহ্যবাহী খাদ্যপণ্যের সংগ্রহ। সহজে অর্ডার করুন, ঘরে বসে গ্রহণ করুন।'}</p>
          {socials.length > 0 && <div className="mt-4 flex gap-2">
            {socials.map(({label,url,icon: Icon}) => <a key={label} href={url} aria-label={label} target="_blank" rel="noopener noreferrer" className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-600 text-emerald-100 hover:bg-emerald-700 hover:text-white focus-visible:ring-2 focus-visible:ring-amber-300"><Icon className="size-4" /></a>)}
          </div>}
        </div>
        <nav aria-label="Quick links">
          <h2 className={columnTitle}>দ্রুত লিংক</h2>
          <ul className="space-y-1">{links.map(l => <li key={l.page}><button type="button" className={linkClass} onClick={() => navigate(l.page)}>{l.label}</button></li>)}</ul>
        </nav>
        <nav aria-label="Product categories">
          <h2 className={columnTitle}>ক্যাটাগরি</h2>
          <ul className="space-y-1">{categories.slice(0,8).map(c => <li key={c.id}><button type="button" className={linkClass} onClick={() => navigate('products',{category:c.slug})}>{c.name}</button></li>)}</ul>
        </nav>
        <div className="col-span-2 min-w-0 md:col-span-3 lg:col-span-1">
          <h2 className={columnTitle}>যোগাযোগ</h2>
          <ul className="space-y-3 text-sm text-emerald-100">
            {address && <li className="flex items-start gap-3"><MapPin className="mt-0.5 size-4 shrink-0 text-amber-300"/><span className="min-w-0 leading-relaxed">{address}</span></li>}
            {phone && <li><a className="flex items-center gap-3 rounded-sm hover:text-white focus-visible:ring-2 focus-visible:ring-amber-300" href={`tel:${phone.replace(/\s/g, '')}`}><Phone className="size-4 shrink-0 text-amber-300"/>{phone}</a></li>}
            {email && <li><a className="flex items-start gap-3 rounded-sm hover:text-white focus-visible:ring-2 focus-visible:ring-amber-300" href={`mailto:${email}`}><Mail className="mt-0.5 size-4 shrink-0 text-amber-300"/><span className="min-w-0 break-all">{email}</span></a></li>}
          </ul>
          {address && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-md border border-emerald-600 px-3 py-2 text-xs font-medium text-emerald-50 hover:border-amber-300 hover:text-amber-200 focus-visible:ring-2 focus-visible:ring-amber-300">View on Map <ExternalLink className="size-3" /></a>}
        </div>
      </div>
      <div className="border-t border-emerald-700/80 bg-[#0d332a]">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-3 px-4 py-4 text-xs text-emerald-100 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <p suppressHydrationWarning>© {new Date().getFullYear()} {siteName}. All rights reserved.</p>
          <nav className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Policies">{policies.map(link => <button key={link.page} type="button" onClick={() => navigate(link.page)} className="rounded-sm hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-amber-300">{link.label}</button>)}</nav>
          <p className="text-amber-200">Made in Bangladesh</p>
        </div>
      </div>
      <AnimatePresence>
        {showBackToTop && <motion.button initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:10}} onClick={() => window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})} aria-label="Back to top" className="fixed bottom-24 right-4 z-50 flex h-11 w-11 items-center justify-center rounded-full border border-emerald-500 bg-emerald-800 text-white shadow-lg hover:bg-emerald-700 lg:bottom-5"><ArrowUp className="size-5" /></motion.button>}
      </AnimatePresence>
    </footer>
  )
}
