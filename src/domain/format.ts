import type { DateStyle } from './types'

/**
 * How numbers, money, dates, and times read, in one place. Numbers read the
 * same in every browser, as 1,234.5, so a quantity never changes meaning
 * between people. Dates follow the winery's preference.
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

/** English either way, so month names match the rest of the app. */
const dateLocales: Record<DateStyle, string> = { 'month-first': 'en-US', 'day-first': 'en-GB' }

function dateFormatters(style: DateStyle) {
  const make = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(dateLocales[style], options)
  // A 24-hour clock reads 09:05; a 12-hour one, 9:05 AM.
  const hour = style === 'day-first' ? '2-digit' : 'numeric'
  return {
    style,
    date: make({ month: 'short', day: 'numeric', year: 'numeric' }),
    dateTime: make({ month: 'short', day: 'numeric', hour, minute: '2-digit' }),
    day: make({ month: 'short', day: 'numeric' }),
    // A 24-hour axis reads 14:00 rather than a bare 14.
    hour: make(style === 'day-first' ? { hour: '2-digit', minute: '2-digit' } : { hour: 'numeric' }),
    time: make({ hour, minute: '2-digit' }),
    month: make({ month: 'short', year: 'numeric' }),
  }
}

let dates = dateFormatters('month-first')

/** A sample of a style, for choosing between them: Dec 31, 2026, 2:30 PM. */
export function dateStyleExample(style: DateStyle) {
  const formatters = dateFormatters(style)
  const sample = new Date(2026, 11, 31, 14, 30)
  return `${formatters.date.format(sample)}, ${formatters.time.format(sample)}`
}

/** Sets how dates and times read everywhere, from the winery's preference. */
export function setDateStyle(style: DateStyle = 'month-first') {
  if (style !== dates.style) dates = dateFormatters(style)
}

type When = string | number | Date

/** A YYYY-MM-DD day as a date here, so 2026-12-23 is the 23rd in every time zone; null if it isn't a day. */
export function localDay(day: string) {
  const [year, month, date] = day.split('-').map(Number)
  return year && month && date ? new Date(year, month - 1, date) : null
}

/** Dec 8, 2026, or 8 Dec 2026. */
export const formatDate = (value: When) => dates.date.format(new Date(value))
/** Dec 8, 2:30 PM, or 8 Dec, 14:30. */
export const formatDateTime = (value: When) => dates.dateTime.format(new Date(value))
/** Dec 8, or 8 Dec. */
export const formatDay = (value: When) => dates.day.format(new Date(value))
/** 2 PM, or 14:00, for a time axis. */
export const formatHour = (value: When) => dates.hour.format(new Date(value))
/** 2:30 PM, or 14:30. */
export const formatTime = (value: When) => dates.time.format(new Date(value))
/** Dec 2026. */
export const formatMonth = (value: When) => dates.month.format(new Date(value))
