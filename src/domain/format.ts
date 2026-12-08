/**
 * How numbers and money read, in one place. Numbers read the same in every
 * browser, as 1,234.5, so a quantity never changes meaning between people.
 */
const numberLocale = 'en-US'

const numberFormatters = new Map<number, Intl.NumberFormat>()

/** A number with up to `decimals` decimal places, thousands separated: 1,234.5. */
export function formatNumber(value: number, decimals = 3) {
  let formatter = numberFormatters.get(decimals)
  if (!formatter) {
    formatter = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: decimals })
    numberFormatters.set(decimals, formatter)
  }
  return formatter.format(value)
}

export const formatVolume = (volumeL: number) => `${formatNumber(volumeL, 1)} L`

export function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat(numberLocale, { style: 'currency', currency }).format(value)
}
