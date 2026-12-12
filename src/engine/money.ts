const ISO = 'USD|EUR|GBP|JPY|CNY|INR|CHF|AUD|CAD|SGD|AED|SAR|ZAR|BRL|MXN|SEK|NOK|DKK|KRW|QAR|OMR|BHD|KWD'
const SYMBOL = '\\$|€|£|¥|₹'
const CURRENCY = `${ISO}|${SYMBOL}`
const NUMBER = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?'

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function normNum(value: number): string {
  return round2(value).toFixed(2)
}

export function parseLooseNumber(raw: string): number | null {
  const trimmed = raw
    .trim()
    .replace(new RegExp(`^(?:${ISO}|\\$|€|£|¥|₹)\\s*`, 'i'), '')
    .replace(new RegExp(`\\s*(?:${ISO})$`, 'i'), '')
  if (!/^[-+]?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?$/.test(trimmed)) return null
  const value = Number(trimmed.replace(/,/g, ''))
  return Number.isFinite(value) ? value : null
}

/** Rebuild a monetary literal in the same currency position as `sample`, with grouped cents. */
export function formatLike(sample: string, value: number): string {
  const prefix = sample.match(new RegExp(`^\\s*(${ISO}|\\$|€|£|¥|₹)\\s*`, 'i'))
  const suffix = sample.match(new RegExp(`\\s*(${ISO})\\s*$`, 'i'))
  const negative = value < 0
  const [whole, cents] = Math.abs(round2(value)).toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const num = `${negative ? '-' : ''}${grouped}.${cents}`
  if (prefix) {
    const raw = prefix[1]
    const cur = /^[A-Za-z]{3}$/.test(raw) ? raw.toUpperCase() : raw
    const tight = new RegExp(`^\\s*(?:\\$|€|£|¥|₹)\\d`).test(sample)
    return tight ? `${cur}${num}` : `${cur} ${num}`
  }
  if (suffix) return `${num} ${suffix[1].toUpperCase()}`
  return num
}

export const MONEY_PATTERN = new RegExp(
  `(?:(?<cur1>${CURRENCY})\\s*)(?<num1>${NUMBER})|(?<num2>${NUMBER})\\s*(?<cur2>${ISO})`,
  'gi',
)

export function moneySlices(text: string): { start: number; end: number; value: string; amount: number }[] {
  const found: { start: number; end: number; value: string; amount: number }[] = []
  for (const match of text.matchAll(MONEY_PATTERN)) {
    if (match.index == null) continue
    const amount = parseLooseNumber(match[0])
    if (amount == null) continue
    found.push({ start: match.index, end: match.index + match[0].length, value: match[0], amount })
  }
  return found
}
