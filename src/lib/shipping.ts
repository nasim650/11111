export const defaultShippingSettings = {
  shippingCharge: 120,
  additionalKgCharge: 20,
  freeShippingThreshold: 2000,
}

export const shippingConfigKeys = [
  'delivery_charge', 'shippingCharge', 'delivery_per_additional_kg',
  'free_delivery_min', 'freeShippingThreshold',
]

export function shippingSettings(config: Record<string, string>) {
  const amount = (value: string | undefined, fallback: number) =>
    value?.trim() && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : fallback
  return {
    shippingCharge: amount(config.delivery_charge ?? config.shippingCharge, defaultShippingSettings.shippingCharge),
    additionalKgCharge: amount(config.delivery_per_additional_kg, defaultShippingSettings.additionalKgCharge),
    freeShippingThreshold: amount(config.free_delivery_min ?? config.freeShippingThreshold, defaultShippingSettings.freeShippingThreshold),
  }
}

type Line = { unit?: string | null; quantity: number }
type Settings = Partial<typeof defaultShippingSettings>

// Catalog units include Bengali numerals such as ১ কেজি and ৩ কেজি.
// Plain kg is one kilogram; non-weight units conservatively use one kg.
export function unitWeightKg(unit?: string | null): number {
  const normalized = (unit ?? '').toLowerCase().replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit))).trim()
  const match = normalized.match(/^(?:(\d+(?:\.\d+)?)\s*)?(kg|kilograms?|kilo|কেজি|কিলোগ্রাম|g|grams?|গ্রাম)$/u)
  if (!match) return 1
  const value = Number(match[1] ?? 1)
  if (!Number.isFinite(value) || value <= 0) return 1
  return /^(g|grams?|গ্রাম)$/.test(match[2]) ? value / 1000 : value
}

export function shippingWeightKg(items: Line[]): number {
  return items.reduce((sum, item) => sum + Math.max(0, item.quantity) * unitWeightKg(item.unit), 0)
}

export function calculateShipping(items: Line[], subtotal: number, config?: Settings | null): number {
  const { shippingCharge, additionalKgCharge, freeShippingThreshold } = { ...defaultShippingSettings, ...config }
  const weight = shippingWeightKg(items)
  if (weight <= 0 || (freeShippingThreshold > 0 && subtotal >= freeShippingThreshold)) return 0
  return Math.round((shippingCharge + Math.max(0, Math.ceil(weight - 1e-9) - 1) * additionalKgCharge) * 100) / 100
}
