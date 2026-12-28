'use client'

import { useState } from 'react'
import type { SmartAddressData } from '@/lib/bangladesh-address'
import { districts, divisionOf } from '@/lib/checkout-address'
import { BD_UPAZILAS_BY_DISTRICT } from '@/lib/bangladesh-locations'
import { asciiDigits, cleanText, isValidBangladeshPhone, normalizePhone } from '@/lib/validation'
import { useLanguage } from './PurchaseUI'

const bnDistrict: Record<string, string> = {
  Dhaka: 'ঢাকা',
  Faridpur: 'ফরিদপুর',
  Gazipur: 'গাজীপুর',
  Gopalganj: 'গোপালগঞ্জ',
  Kishoreganj: 'কিশোরগঞ্জ',
  Madaripur: 'মাদারীপুর',
  Manikganj: 'মানিকগঞ্জ',
  Munshiganj: 'মুন্সিগঞ্জ',
  Narayanganj: 'নারায়ণগঞ্জ',
  Narsingdi: 'নরসিংদী',
  Rajbari: 'রাজবাড়ী',
  Shariatpur: 'শরীয়তপুর',
  Tangail: 'টাঙ্গাইল',
  Chattogram: 'চট্টগ্রাম',
  Comilla: 'কুমিল্লা',
  "Cox's Bazar": 'কক্সবাজার',
  Feni: 'ফেনী',
  Khagrachhari: 'খাগড়াছড়ি',
  Lakshmipur: 'লক্ষ্মীপুর',
  Noakhali: 'নোয়াখালী',
  Rangamati: 'রাঙামাটি',
  Brahmanbaria: 'ব্রাহ্মণবাড়িয়া',
  Chandpur: 'চাঁদপুর',
  Bandarban: 'বান্দরবান',
  Rajshahi: 'রাজশাহী',
  Bogra: 'বগুড়া',
  Joypurhat: 'জয়পুরহাট',
  Naogaon: 'নওগাঁ',
  Natore: 'নাটোর',
  Nawabganj: 'চাঁপাইনবাবগঞ্জ',
  Pabna: 'পাবনা',
  Sirajganj: 'সিরাজগঞ্জ',
  Khulna: 'খুলনা',
  Bagerhat: 'বাগেরহাট',
  Chuadanga: 'চুয়াডাঙ্গা',
  Jessore: 'যশোর',
  Jhenaidah: 'ঝিনাইদহ',
  Kushtia: 'কুষ্টিয়া',
  Magura: 'মাগুরা',
  Meherpur: 'মেহেরপুর',
  Narail: 'নড়াইল',
  Satkhira: 'সাতক্ষীরা',
  Barishal: 'বরিশাল',
  Barguna: 'বরগুনা',
  Bhola: 'ভোলা',
  Jhalokati: 'ঝালকাঠি',
  Patuakhali: 'পটুয়াখালী',
  Pirojpur: 'পিরোজপুর',
  Sylhet: 'সিলেট',
  Habiganj: 'হবিগঞ্জ',
  Moulvibazar: 'মৌলভীবাজার',
  Sunamganj: 'সুনামগঞ্জ',
  Rangpur: 'রংপুর',
  Dinajpur: 'দিনাজপুর',
  Gaibandha: 'গাইবান্ধা',
  Kurigram: 'কুড়িগ্রাম',
  Lalmonirhat: 'লালমনিরহাট',
  Nilphamari: 'নীলফামারী',
  Panchagarh: 'পঞ্চগড়',
  Thakurgaon: 'ঠাকুরগাঁও',
  Mymensingh: 'ময়মনসিংহ',
  Jamalpur: 'জামালপুর',
  Netrokona: 'নেত্রকোনা',
  Sherpur: 'শেরপুর',
}
export function localAddress(value: string, bn: boolean) {
  if (!bn) return value
  return value
    .split(', ')
    .map((p) => (Object.hasOwn(bnDistrict, p) ? bnDistrict[p] : p))
    .join(', ')
}

export function initialAddress(values?: Partial<SmartAddressData>): SmartAddressData {
  return {
    name: '',
    phone: '',
    district: '',
    division: '',
    upazila: '',
    addressDetail: '',
    label: 'Home',
    ...values,
  }
}
export function validAddress(s: SmartAddressData) {
  return {
    name: !!cleanText(s.name, 80),
    phone: isValidBangladeshPhone(s.phone),
    district: !!divisionOf(s.district),
    upazila: !!cleanText(s.upazila, 80),
    addressDetail: !!cleanText(s.addressDetail, 240, true),
    altPhone: !s.altPhone || isValidBangladeshPhone(s.altPhone),
    postalCode: !s.postalCode || /^[0-9]{4}$/.test(asciiDigits(s.postalCode)),
    landmark: !s.landmark || !!cleanText(s.landmark, 70, true),
    unionOrArea: !s.unionOrArea || !!cleanText(s.unionOrArea, 70, true),
    deliveryNote: !s.deliveryNote || !!cleanText(s.deliveryNote, 200, true),
  }
}
export function cleanAddress(s: SmartAddressData) {
  return {
    ...s,
    division: divisionOf(s.district),
    phone: normalizePhone(s.phone) || '',
    altPhone: normalizePhone(s.altPhone) || '',
    postalCode: asciiDigits(s.postalCode || ''),
  }
}
type Fields = {
  value: SmartAddressData
  change: (next: SmartAddressData) => void
  submitted: boolean
  book?: boolean
}
export function AddressFields({ value: s, change, submitted, book }: Fields) {
  const { t, bn } = useLanguage()
  const valid = validAddress(s)
  const invalid = (key: keyof typeof valid) => submitted && !valid[key]
  function input(
    key: Exclude<keyof typeof valid, 'district'>,
    label: string,
    placeholder: string,
    autocomplete: string,
    maxLength: number,
    message?: string,
  ) {
    const phone = key === 'phone' || key === 'altPhone'
    return (
      <label className="kk-field">
        {label}
        <input
          name={key}
          type={phone ? 'tel' : 'text'}
          inputMode={key === 'postalCode' ? 'numeric' : undefined}
          autoComplete={autocomplete}
          placeholder={placeholder}
          maxLength={maxLength}
          value={s[key] || ''}
          aria-invalid={invalid(key)}
          list={key === 'upazila' && !bn ? 'kk-thanas' : undefined}
          onChange={(e) => change({ ...s, [key]: e.target.value })}
        />
        {invalid(key) && (
          <small className="kk-alert">{message || t('Please check this field.', 'তথ্যটি ঠিক করে দিন।')}</small>
        )}
      </label>
    )
  }
  const phoneError = t('Enter a valid Bangladesh mobile number.', 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন।')
  const [extras, setExtras] = useState(false)
  return (
    <div className="kk-fields">
      <div className="kk-pair kk-contact">
        {input(
          'name',
          t('Full name', 'পুরো নাম'),
          t('Recipient’s name', 'যিনি পণ্য নেবেন তাঁর নাম'),
          'name',
          80,
        )}
        {input(
          'phone',
          t('Mobile number', 'মোবাইল নম্বর'),
          t('01XXXXXXXXX', '০১XXXXXXXXX'),
          'tel',
          20,
          phoneError,
        )}
      </div>
      <div className="kk-pair">
        <label className="kk-field">
          {t('District', 'জেলা')}
          <select
            name="district"
            autoComplete="address-level2"
            value={s.district}
            aria-invalid={invalid('district')}
            onChange={(e) =>
              change({
                ...s,
                district: e.target.value,
                division: divisionOf(e.target.value),
                upazila: '',
                unionOrArea: '',
                postalCode: '',
              })
            }
          >
            <option value="">{t('Select district', 'জেলা বাছুন')}</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {bn ? bnDistrict[d] : d === 'Nawabganj' ? 'Chapainawabganj' : d}
              </option>
            ))}
          </select>
          {invalid('district') && <small className="kk-alert">{t('Select a district.', 'জেলা বাছুন।')}</small>}
        </label>
        {input(
          'upazila',
          t('Thana / Upazila', 'থানা বা উপজেলা'),
          t('Type your area', 'থানা লিখুন'),
          'address-level3',
          80,
        )}
        <datalist id="kk-thanas">
          {(BD_UPAZILAS_BY_DISTRICT[s.district] || []).map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      </div>
      {input(
        'addressDetail',
        t('House, road or village', 'বাড়ি, রোড বা গ্রামের নাম'),
        t('House, flat, road, area or village', 'বাড়ি, ফ্ল্যাট, রাস্তা, এলাকা বা গ্রাম'),
        'street-address',
        240,
      )}
      {book && (
        <>
          <div className="kk-pair">
            <label className="kk-field">
              {t('Address label', 'ঠিকানার ধরন')}
              <select value={s.label} onChange={(e) => change({ ...s, label: e.target.value })}>
                {['Home', 'Office', 'Family', 'Shop', 'Other'].map((v, i) => (
                  <option key={v} value={v}>
                    {t(v, ['বাসা', 'অফিস', 'পরিবার', 'দোকান', 'অন্যান্য'][i])}
                  </option>
                ))}
              </select>
            </label>
            {input(
              'postalCode',
              t('Postcode (optional)', 'পোস্টকোড (ঐচ্ছিক)'),
              t('4 digits', '৪ সংখ্যা'),
              'postal-code',
              4,
            )}
          </div>
          <button type="button" className="kk-link" aria-expanded={extras} onClick={() => setExtras(!extras)}>
            {extras ? '− ' : '+ '}
            {t('Additional details', 'অতিরিক্ত তথ্য')}
          </button>
          {(extras ||
            ['altPhone', 'landmark', 'unionOrArea', 'deliveryNote'].some((k) =>
              invalid(k as keyof typeof valid),
            )) && (
            <>
              {input('altPhone', t('Alternative phone', 'বিকল্প ফোন'), '01XXXXXXXXX', 'off', 20, phoneError)}
              {input('unionOrArea', t('Area or union', 'এলাকা বা ইউনিয়ন'), '', 'off', 70)}
              {input('landmark', t('Landmark', 'পরিচিত স্থান'), '', 'off', 70)}
              {input('deliveryNote', t('Delivery note', 'ডেলিভারি নোট'), '', 'off', 200)}
            </>
          )}
        </>
      )}
    </div>
  )
}
type Props = {
  initialValues?: Partial<SmartAddressData>
  onSubmit: (data: SmartAddressData) => Promise<void> | void
  onCancel?: () => void
  isSubmitting?: boolean
  submitLabel?: string
  showDefaultCheckbox?: boolean
}
export default function SmartAddressForm({
  initialValues,
  onSubmit,
  onCancel,
  isSubmitting,
  submitLabel,
  showDefaultCheckbox = true,
}: Props) {
  const [value, change] = useState(() => initialAddress(initialValues))
  const [submitted, setSubmitted] = useState(false)
  const { t, bn } = useLanguage()
  return (
    <form
      className="kk-fields"
      onSubmit={(e) => {
        e.preventDefault()
        setSubmitted(true)
        if (Object.values(validAddress(value)).every(Boolean)) void onSubmit(cleanAddress(value))
      }}
    >
      <AddressFields value={value} change={change} submitted={submitted} book />
      {showDefaultCheckbox && (
        <label className="kk-check">
          <input
            type="checkbox"
            checked={!!value.isDefault}
            onChange={(e) => change({ ...value, isDefault: e.target.checked })}
          />
          {t('Use as default address', 'প্রধান ঠিকানা হিসেবে রাখুন')}
        </label>
      )}
      <div className="kk-form-footer">
        {onCancel && (
          <button className="kk-secondary" type="button" onClick={onCancel}>
            {t('Cancel', 'বাতিল')}
          </button>
        )}
        <button type="submit" disabled={isSubmitting} className="kk-primary">
          {isSubmitting ? t('Saving…', 'সেভ হচ্ছে…') : bn ? 'ঠিকানা সেভ করুন' : submitLabel || 'Save address'}
        </button>
      </div>
    </form>
  )
}
