'use client'

import { useState, useEffect } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '@/lib/store'
import { asciiDigits, parseIdentifier, validateRegistration, validateStrongPassword } from '@/lib/validation'
import { messageFor, PurchaseLayout, submitJSON, useLanguage } from './PurchaseUI'
import PurchasePolicy from './PurchasePolicy'

function Password({
  value,
  set,
  label,
  existing = false,
}: {
  value: string
  set: (v: string) => void
  label: string
  existing?: boolean
}) {
  const [visible, toggle] = useState(false)
  const { t } = useLanguage()
  const reveal = t('Show password', 'পাসওয়ার্ড দেখুন')
  const hide = t('Hide password', 'পাসওয়ার্ড লুকান')
  return (
    <label className="kk-field">
      {label}
      <span>
        <input
          type={visible ? 'text' : 'password'}
          autoComplete={existing ? 'current-password' : 'new-password'}
          maxLength={128}
          placeholder="••••••••"
          value={value}
          onChange={(e) => set(e.target.value)}
        />
        <button
          type="button"
          aria-label={visible ? hide : reveal}
          aria-pressed={visible}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </span>
    </label>
  )
}
type Mode = 'login' | 'register' | 'reset'
export default function AccountForm({ mode }: { mode: Mode }) {
  const { t, bn, num } = useLanguage()
  const { navigate, pageParams, login, register, siteConfig } = useAppStore()
  const [name, setName] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [terms, setTerms] = useState(false)
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [seconds, count] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>()
  const [problem, show] = useState<[string, string]>()
  const signup = mode === 'register'
  const reset = mode === 'reset'
  const returning = pageParams.returnTo === 'checkout'
  function back() {
    if (returning) navigate('checkout', pageParams.checkout as Record<string, unknown>)
    else navigate('home')
  }
  useEffect(() => {
    if (seconds < 1) return
    const timer = setTimeout(() => count((n) => Math.max(0, n - 1)), 1000)
    return () => clearTimeout(timer)
  }, [seconds])
  const data = {
    name: name.trim(),
    phone: identifier,
    email: email.trim() || undefined,
    password,
    confirmPassword: repeat,
  }
  async function send() {
    setError(null)
    show(undefined)
    setLoading(true)
    try {
      await submitJSON(
        signup ? '/api/auth/register/send' : '/api/auth/forgot-password',
        signup ? { phone: identifier } : { identifier },
      )
      setSent(true)
      count(60)
      setCode('')
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (loading) return
    setError(null)
    show(undefined)
    if (!sent) {
      const parsed = parseIdentifier(identifier)
      if (signup && name.trim().length < 2) return show(['Enter your full name.', 'পুরো নাম লিখুন।'])
      if (parsed.type === 'invalid' || (signup && parsed.type !== 'phone'))
        return show(
          signup
            ? ['Enter a valid mobile number.', 'সঠিক মোবাইল নম্বর দিন।']
            : ['Enter a valid mobile number or email.', 'সঠিক মোবাইল নম্বর বা ইমেইল দিন।'],
        )
      if (signup) {
        const valid = validateRegistration(data)
        if (!valid.ok) {
          if (valid.errors.email) return show(['Check your email address.', 'ইমেইল ঠিকানা যাচাই করুন।'])
          if (valid.errors.password)
            return show(['Use 6–128 characters for your password.', 'পাসওয়ার্ড ৬–১২৮ অক্ষরের হতে হবে।'])
          if (valid.errors.confirmPassword) return show(['Passwords do not match.', 'দুটি পাসওয়ার্ড মেলেনি।'])
          return show(['Check your name and mobile number.', 'নাম ও নম্বর মিলিয়ে নিন।'])
        }
        if (!terms)
          return show([
            'Please agree to the terms and privacy policy.',
            'শর্তাবলি ও গোপনীয়তা নীতিতে সম্মতি দিন।',
          ])
      }
      if (reset || signup) return send()
      if (!password) return show(['Enter your password.', 'পাসওয়ার্ড দিন।'])
    }
    if (sent && code.length !== 6) return show(['Enter the six-digit code.', '৬ সংখ্যার কোড দিন।'])
    if (reset && validateStrongPassword(password))
      return show(['Use 6–128 characters for your password.', 'পাসওয়ার্ড ৬–১২৮ অক্ষরের হতে হবে।'])
    if (reset && password !== repeat) return show(['Passwords do not match.', 'দুটি পাসওয়ার্ড মেলেনি।'])
    setLoading(true)
    try {
      if (reset) {
        await submitJSON('/api/auth/reset-password', { identifier, code, password })
        toast.success(
          t(
            'Password updated. Sign in with your new password.',
            'পাসওয়ার্ড বদলেছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।',
          ),
        )
        navigate('login', pageParams)
        return
      }
      if (signup) await register({ ...data, code })
      else await login({ identifier: identifier.trim(), password })
      if (useAppStore.getState().user?.role === 'admin') navigate('admin-dashboard')
      else back()
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }
  const title = sent
    ? t('Verify your code', 'কোড যাচাই করুন')
    : reset
      ? t('Reset password', 'পাসওয়ার্ড রিসেট')
      : signup
        ? t('Create account', 'অ্যাকাউন্ট খুলুন')
        : t('Sign in', 'লগইন করুন')
  const submitText = sent
    ? reset
      ? t('Save new password', 'নতুন পাসওয়ার্ড সেভ করুন')
      : t('Verify & create account', 'যাচাই করে অ্যাকাউন্ট খুলুন')
    : reset
      ? t('Send code', 'কোড পাঠান')
      : signup
        ? t('Verify mobile number', 'মোবাইল নম্বর যাচাই করুন')
        : returning
          ? t('Sign in & return to checkout', 'লগইন করে অর্ডারে ফিরুন')
          : t('Sign in', 'লগইন করুন')
  const cartCount = useAppStore((s) => s.cartItems.length)
  const guest = returning || cartCount > 0
  return (
    <PurchaseLayout
      back={() => (reset ? navigate('login', pageParams) : back())}
      backLabel={reset ? t('Sign in', 'লগইন') : returning ? t('Checkout', 'অর্ডারে ফিরুন') : t('Home', 'হোম')}
    >
      <main className="kk-auth">
        <form className="kk-card kk-stack" noValidate onSubmit={submit}>
          <div className="text-center grid justify-items-center gap-2">
            {sent ? (
              <span className="rounded-full bg-emerald-50 p-4 text-emerald-800">
                <LockKeyhole size={28} />
              </span>
            ) : (
              <img
                width={59}
                height={59}
                src={siteConfig?.logo || '/all_logo.png'}
                alt={t('Khati Khadyo', 'খাঁটি খাদ্য')}
              />
            )}
            <h1>{title}</h1>
            <p className="kk-muted">
              {sent
                ? t('Enter the code sent to ', '৬ সংখ্যার কোড দেওয়া হয়েছে এই ঠিকানায় ') + identifier
                : reset
                  ? t('Use your registered mobile number or email.', 'নিবন্ধিত মোবাইল নম্বর বা ইমেইল দিন।')
                  : signup
                    ? t(
                        'Save addresses and keep track of your orders.',
                        'ঠিকানা ও অর্ডারের তথ্য এক জায়গায় রাখুন।',
                      )
                    : t('Use your saved addresses for faster checkout.', 'আগের ঠিকানা দিয়ে দ্রুত অর্ডার করুন।')}
            </p>
          </div>
          <fieldset disabled={loading} className="kk-stack">
            {!sent && (
              <>
                {signup && (
                  <label className="kk-field">
                    {t('Full name', 'পুরো নাম')}
                    <input
                      value={name}
                      autoComplete="name"
                      maxLength={80}
                      placeholder={t('Your name', 'আপনার নাম')}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                )}
                <label className="kk-field">
                  {signup
                    ? t('Mobile number', 'মোবাইল নম্বর')
                    : t('Mobile number or email', 'মোবাইল নম্বর বা ইমেইল')}
                  <input
                    type={signup ? 'tel' : 'text'}
                    autoComplete={signup ? 'tel' : 'username'}
                    autoCapitalize="none"
                    placeholder={signup ? '01XXXXXXXXX' : t('Phone or email', 'ফোন বা ইমেইল')}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                  />
                </label>
                {signup && (
                  <label className="kk-field">
                    {t('Email (optional)', 'ইমেইল (ঐচ্ছিক)')}
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                    />
                  </label>
                )}
              </>
            )}
            {sent && (
              <>
                <input
                  aria-label={t('Verification code', 'যাচাইকরণ কোড')}
                  type="text"
                  className="kk-box kk-otp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(asciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                />
                <div className="kk-between">
                  <button
                    className="kk-link"
                    type="button"
                    onClick={() => {
                      setSent(false)
                      setError(null)
                      show(undefined)
                    }}
                  >
                    {t('Change details', 'তথ্য বদলান')}
                  </button>
                  <button className="kk-link" type="button" disabled={seconds > 0} onClick={send}>
                    {t('Resend code', 'আবার পাঠান')}
                    {seconds > 0 ? ' (' + num(seconds) + ')' : ''}
                  </button>
                </div>
              </>
            )}
            {((!reset && !sent) || (reset && sent)) && (
              <>
                <Password
                  value={password}
                  set={setPassword}
                  existing={!signup && !reset}
                  label={reset ? t('New password', 'নতুন পাসওয়ার্ড') : t('Password', 'পাসওয়ার্ড')}
                />
                {signup || reset ? (
                  <>
                    <p className="kk-note">{t('Use at least 12 characters (up to 72 UTF-8 bytes).', 'কমপক্ষে ১২ অক্ষর দিন।')}</p>
                    <Password
                      value={repeat}
                      set={setRepeat}
                      label={t('Confirm password', 'পাসওয়ার্ড আবার দিন')}
                    />
                  </>
                ) : (
                  <button
                    type="button"
                    className="kk-link justify-self-end"
                    onClick={() => navigate('forgot-password', pageParams)}
                  >
                    {t('Forgot password?', 'পাসওয়ার্ড ভুলে গেছেন?')}
                  </button>
                )}
              </>
            )}
            {signup && !sent && (
              <div className="kk-check">
                <input
                  type="checkbox"
                  id="signup-agree"
                  checked={terms}
                  onChange={(e) => setTerms(e.target.checked)}
                />
                <span className="kk-note">
                  <label htmlFor="signup-agree">{t('I agree to the ', 'আমি ')}</label>
                  <PurchasePolicy label={t('terms', 'শর্তাবলি')} slug="terms" />
                  {t(' and ', ' ও ')}
                  <PurchasePolicy label={t('privacy policy', 'গোপনীয়তা নীতি')} slug="privacy" />
                  {t('.', ' মেনে নিচ্ছি।')}
                </span>
              </div>
            )}
            {!!(problem || error) && (
              <p className="kk-error" role="alert">
                {problem ? t(...problem) : messageFor(error, bn)}
              </p>
            )}
            <button type="submit" className="kk-primary">
              {loading ? t('Please wait…', 'অপেক্ষা করুন…') : submitText}
              <ArrowRight size={18} />
            </button>
          </fieldset>
          {guest && (
            <button
              className="kk-secondary"
              type="button"
              disabled={loading}
              onClick={() => (returning ? back() : navigate('checkout'))}
            >
              {t('Checkout without an account', 'অ্যাকাউন্ট ছাড়াই অর্ডার করুন')}
            </button>
          )}
          <div className="kk-sep" />
          <div className="kk-line justify-center">
            <span className="kk-muted">
              {reset ? '' : signup ? t('Already registered?', 'অ্যাকাউন্ট আছে?') : t('New here?', 'নতুন ক্রেতা?')}
            </span>
            <button
              type="button"
              disabled={loading}
              className="kk-link"
              onClick={() => navigate(reset || signup ? 'login' : 'register', pageParams)}
            >
              {reset || signup ? t('Sign in', 'লগইন করুন') : t('Create account', 'অ্যাকাউন্ট খুলুন')}
            </button>
          </div>
        </form>
      </main>
    </PurchaseLayout>
  )
}
