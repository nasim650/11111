import { BD_DIVISIONS, getDistrictsForDivision } from './bangladesh-locations'
import { packSmartAddress, unpackSmartAddress, type SmartAddressData } from './bangladesh-address'
import { cleanText, isValidBangladeshPhone, normalizePhone, validateAddressParts } from './validation'

export const districts = BD_DIVISIONS.flatMap(getDistrictsForDivision).sort()
export function divisionOf(district: string) {
  return BD_DIVISIONS.find((d) => getDistrictsForDivision(d).includes(district)) || ''
}

export function addressLine(s: SmartAddressData) {
  const line = [s.addressDetail, s.unionOrArea, s.upazila, s.district, s.division, s.postalCode, s.landmark]
  return [...new Set(line.map((v) => v?.trim()).filter(Boolean))].join(', ')
}

export function addressPayload(s: SmartAddressData) {
  return { ...s, address: s.addressDetail, city: s.upazila, division: divisionOf(s.district) }
}

// Validate the human-readable fields before producing the legacy address-book encoding.
export function addressRecord(body: Record<string, unknown>) {
  const result = validateAddressParts(body)
  if (!result.ok) return result
  const { name, phone, city, district, address, postalCode } = result.data
  const division = divisionOf(district || '')
  if (!division) return { ok: false as const, errors: { district: 'Select a district' } }
  const smart: SmartAddressData = {
    name,
    phone,
    addressDetail: address,
    upazila: city,
    district: district!,
    division,
    postalCode: postalCode || '',
    label: 'Home',
    isDefault: body.isDefault === true,
  }
  if (body.altPhone) {
    const alt = normalizePhone(body.altPhone)
    if (!alt || !isValidBangladeshPhone(alt))
      return { ok: false as const, errors: { altPhone: 'Invalid alternative number' } }
    smart.altPhone = alt
  }
  for (const key of ['label', 'landmark', 'deliveryNote', 'unionOrArea'] as const) {
    if (!body[key]) continue
    const value = cleanText(body[key], key === 'deliveryNote' ? 200 : 70, true)
    if (!value) return { ok: false as const, errors: { [key]: 'Invalid address field' } }
    smart[key] = value
  }
  return { ok: true as const, data: packSmartAddress(smart) }
}

export function orderAddress(record: {
  address: string
  city: string
  district?: string | null
  postalCode?: string | null
}) {
  const s = unpackSmartAddress(record)
  const line = addressLine(s)
  return s.altPhone ? line + ', Alt phone ' + s.altPhone : line
}
