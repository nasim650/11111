export function shippingSettings(config: Record<string, string>) {
  const amount = (value: string | undefined, fallback: number) =>
    value?.trim() && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : fallback
  return {
    shippingCharge: amount(config.delivery_charge ?? config.shippingCharge, 60),
    freeShippingThreshold: amount(config.free_delivery_min ?? config.freeShippingThreshold, 500),
  }
}
