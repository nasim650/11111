import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getUserRoleFromRequest } from '@/lib/request-user'
import { isAdmin } from '@/lib/utils'
import { getCachedData, invalidateCache } from '@/lib/cache'

// Only settings deliberately consumed by the storefront may cross the public boundary.
const PUBLIC_KEYS = new Set([
  'siteName','site_name','tagline','description','logo','favicon','primaryColor','primary_color','secondaryColor','secondary_color','accentColor','accent_color',
  'currency','currencySymbol','currency_symbol','phone','email','address','whatsapp','facebook','instagram','twitter','youtube',
  'socialLinks.facebook','socialLinks.instagram','socialLinks.twitter','socialLinks.youtube','footerText','metaTitle','metaDescription','metaKeywords',
  'domain_name','delivery_charge','delivery_per_additional_kg','free_delivery_min','shippingCharge','additionalKgCharge','freeShippingThreshold',
  'taxRate','cod_enabled','enableCod','enableOnlinePayment','minOrderAmount','returnWindowDays','deliveryZones','maintenanceMode','maintenance_mode',
  'announcement_enabled','announcement_text','free_delivery_enabled','free_delivery_min_amount','free_delivery_message','homepage_promo_text','flash_sale'
])

export async function GET(request: NextRequest) {
  try {
    const isAdminUser = isAdmin(await getUserRoleFromRequest(request))
    const configs = isAdminUser
      ? await db.siteConfig.findMany({ orderBy: [{ group: 'asc' }, { key: 'asc' }] })
      : await getCachedData({ key: 'site-config:public:v3', tags: ['site-config'], revalidate: 3600 }, () =>
        db.siteConfig.findMany({ where: { key: { in: [...PUBLIC_KEYS] } }, orderBy: [{ group: 'asc' }, { key: 'asc' }] }))
    // Never place an authenticated settings response in shared HTTP caches.
    return NextResponse.json({ success: true, data: configs }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Get site configs error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const role = await getUserRoleFromRequest(request)
    if (!isAdmin(role)) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { key, value, type, group, label } = body

    if (!key || value === undefined) {
      return NextResponse.json(
        { success: false, error: 'Key and value are required' },
        { status: 400 }
      )
    }

    const config = await db.siteConfig.upsert({
      where: { key },
      update: { value, type: type || 'text', group: group || 'general', label: label || null },
      create: { key, value, type: type || 'text', group: group || 'general', label: label || null },
    })

    // Invalidate site-config cache on mutation
    await invalidateCache(['site-config:admin', 'site-config:public', 'site-config:public:v3'], ['site-config'])

    return NextResponse.json({
      success: true,
      data: config,
    }, { status: 201 })
  } catch (error) {
    console.error('Create/update site config error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}
