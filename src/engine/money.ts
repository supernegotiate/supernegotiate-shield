const CURRENCY = 'AED|USD|EUR|GBP|SAR|QAR|OMR|BHD|KWD'

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function normNum(value: number): string {
  return round2(value).toFixed(2)
}

export function parseLooseNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(/^(?:AED|USD|EUR|GBP|SAR|QAR|OMR|BHD|KWD|\$)\s*/i, '').replace(/\s*(?:AED|USD|EUR|GBP|SAR|QAR|OMR|BHD|KWD)$/i, '')
  if (!/^[-+]?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?$/.test(trimmed)) return null
  const value = Number(trimmed.replace(/,/g, ''))
  return Number.isFinite(value) ? value : null
}

/** Rebuild a monetary literal in the same currency position as `sample`, with grouped cents. */
export function formatLike(sample: string, value: number): string {
  const prefix = sample.match(new RegExp(`^\\s*(${CURRENCY}|\\$)\\s*`, 'i'))
  const suffix = sample.match(new RegExp(`\\s*(${CURRENCY})\\s*$`, 'i'))
  const negative = value < 0
  const [whole, cents] = Math.abs(round2(value)).toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const num = `${negative ? '-' : ''}${grouped}.${cents}`
  if (prefix) return `${prefix[1].toUpperCase() === '$' ? '$' : prefix[1].toUpperCase()} ${num}`
  if (suffix) return `${num} ${suffix[1].toUpperCase()}`
  return num
}

export const MONEY_PATTERN = new RegExp(
  `(?:(?<cur1>${CURRENCY}|\\$)\\s*)(?<num1>\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.(?<dec1>\\d{1,2}))?|(?<num2>\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.(?<dec2>\\d{1,2}))?\\s*(?<cur2>${CURRENCY})`,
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
