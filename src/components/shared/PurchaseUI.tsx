'use client'

import { ChevronLeft, Languages } from 'lucide-react'
import { useAppStore } from '@/lib/store'
import type { ReactNode } from 'react'
import './purchase.css'

const productNames: Record<string, string> = {
  'Pure Deshi Ghee': 'খাঁটি দেশি ঘি',
  'Sundarbans Pure Honey': 'সুন্দরবনের খাঁটি মধু',
  'Basmati Rice': 'বাসমতী চাল',
  'Mustard Oil': 'সরিষার তেল',
  Honey: 'মধু',
  Ghee: 'ঘি',
  'Turmeric Powder': 'হলুদের গুঁড়া',
  'Puffed Rice': 'মুড়ি',
  'Red Lentils': 'মসুর ডাল',
  'Biryani Masala': 'বিরিয়ানি মসলা',
  'Miniket Rice': 'মিনিকেট চাল',
}
export function useLanguage() {
  const language = useAppStore((s) => s.language)
  const bn = language === 'bn'
  const t = (en: string, bengali: string) => (bn ? bengali : en)
  const num = (value: number) => value.toLocaleString(bn ? 'bn-BD' : 'en-US', { maximumFractionDigits: 2 })
  const money = (value: number) => '৳' + num(value)
  function product(name: string) {
    const both = name.match(/^(.+?)\s*\(([^()]+)\)$/)
    if (both && /[\u0980-\u09ff]/.test(both[1]) && /[A-Za-z]/.test(both[2])) return t(both[2], both[1])
    return bn ? productNames[name] || name : name
  }
  function unit(raw: string) {
    if (!bn) return raw
    const units: Record<string, string> = {
      kg: 'কেজি',
      g: 'গ্রাম',
      gm: 'গ্রাম',
      ml: 'মিলি',
      l: 'লিটার',
      liter: 'লিটার',
      pcs: 'টি',
      piece: 'টি',
      pack: 'প্যাক',
    }
    return raw.replace(/\d/g, (v) => num(Number(v))).replace(/[a-z]+/gi, (v) => units[v.toLowerCase()] || v)
  }
  return { language, bn, t, num, money, product, unit }
}
export function LanguageButton() {
  const { bn } = useLanguage()
  return (
    <button
      className="kk-lang"
      type="button"
      lang={bn ? 'en' : 'bn'}
      onClick={() => useAppStore.setState({ language: bn ? 'en' : 'bn' })}
    >
      <Languages size={17} />
      {bn ? 'English' : 'বাংলা'}
    </button>
  )
}
export function PurchaseLayout({
  children,
  back,
  backLabel,
}: {
  children: ReactNode
  back: () => void
  backLabel: string
}) {
  const { language, t } = useLanguage()
  const logo = useAppStore((s) => s.siteConfig?.logo)
  return (
    <div className="kk" lang={language}>
      <header className="kk-top">
        <div>
          <button className="kk-link" type="button" onClick={back}>
            <ChevronLeft size={18} />
            {backLabel}
          </button>
          <div className="kk-brand">
            <img src={logo || '/all_logo.png'} alt="" width={40} height={40} />
            {t('Khati Khadyo', 'খাঁটি খাদ্য')}
          </div>
          <LanguageButton />
        </div>
      </header>
      {children}
    </div>
  )
}

export function messageFor(error: unknown, bn: boolean) {
  const raw = error instanceof Error ? error.message : ''
  const messages: [RegExp, string, string][] = [
    [
      /payment|gateway|sslcommerz/i,
      'Payment could not start. Please retry.',
      'পেমেন্ট শুরু করা যায়নি। আবার চেষ্টা করুন।',
    ],
    [/coupon/i, 'This coupon is not valid for this order.', 'এই অর্ডারে কুপনটি প্রযোজ্য নয়।'],
    [
      /Invalid credentials/i,
      'Check your email or phone and password.',
      'মোবাইল নম্বর বা ইমেইল এবং পাসওয়ার্ড মিলিয়ে নিন।',
    ],
    [
      /already exists/i,
      'This phone or email is already in use. Please sign in.',
      'এই নম্বর বা ইমেইলে অ্যাকাউন্ট আছে। লগইন করুন।',
    ],
    [
      /not (been )?configured|unavailable|unable to (send|deliver|reach)/i,
      'Code delivery is unavailable. You can still order without an account.',
      'এখন কোড পাঠানো যাচ্ছে না। অ্যাকাউন্ট ছাড়াও অর্ডার করতে পারবেন।',
    ],
    [/too many|wait |rate limit/i, 'Please wait before trying again.', 'কিছুক্ষণ পর আবার চেষ্টা করুন।'],
    [
      /code|OTP/i,
      'Invalid or expired code. Check it or request another.',
      'কোডটি ভুল বা মেয়াদ শেষ। আবার কোড নিন।',
    ],
    [
      /stock|not available/i,
      'Stock changed. Please check the quantity.',
      'স্টক পরিবর্তন হয়েছে। পরিমাণ দেখে নিন।',
    ],
    [
      /total changed/i,
      'Prices changed. Review your order and try again.',
      'দাম বদলেছে। হিসাব মিলিয়ে আবার চেষ্টা করুন।',
    ],
    [/address|validation/i, 'Please check your name, number and address.', 'নাম, নম্বর ও ঠিকানা দেখে নিন।'],
    [/authentication|unauthorized/i, 'Your session expired. Please sign in again.', 'আবার লগইন করুন।'],
  ]
  const match = messages.find(([pattern]) => pattern.test(raw))
  return match
    ? match[bn ? 2 : 1]
    : bn
      ? 'অনুরোধটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।'
      : 'Could not complete your request. Please try again.'
}

export async function submitJSON(url: string, body: unknown, method = 'POST') {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok || json.success === false) throw new Error(json.error || 'Request failed')
  return json.data
}
