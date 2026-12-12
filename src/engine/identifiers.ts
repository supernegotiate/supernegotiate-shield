import type { EntityType } from './types'

export interface IdHit {
  start: number
  end: number
  type: EntityType
  value: string
  priority: number
}

const IBAN_COUNTRIES = 'AE|SA|QA|KW|BH|OM|DE|GB|FR|NL|ES|IT|CH|BE|AT|IE|PT|PL|SE|NO|DK|FI|LU|GR|CY|MT|SI|SK|CZ|HU|RO|BG|HR|LT|LV|EE|LI|TR|PK|JO|EG|IL|BR|CR|DO|GT|KZ|XK'

export function collectGlobalIdentifiers(text: string): IdHit[] {
  const hits: IdHit[] = []
  const add = (start: number, end: number, type: EntityType, priority: number) => {
    if (end <= start) return
    hits.push({ start, end, type, value: text.slice(start, end), priority })
  }
  const addGroup = (re: RegExp, type: EntityType, priority: number) => {
    const flagged = new RegExp(re.source, re.flags.includes('d') ? re.flags : `${re.flags}d`)
    for (const match of text.matchAll(flagged)) {
      const indices = match.indices?.[1]
      if (!indices) continue
      add(indices[0], indices[1], type, priority)
    }
  }

  for (const match of text.matchAll(/\b784-\d{4}-\d{7}-\d\b/g)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'NATIONAL_ID', 96)
  }
  for (const match of text.matchAll(/\b\d{3}-\d{2}-\d{4}\b/g)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'NATIONAL_ID', 94)
  }
  addGroup(/\b(?:national\s+id|ssn|nino|nin|emirates\s+id)[\s:#-]*([A-Z0-9][A-Z0-9-]{4,18})\b/gi, 'NATIONAL_ID', 93)
  for (const match of text.matchAll(/\b[A-CEGHJ-PR-TW-Z]{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?[A-D]\b/gi)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'NATIONAL_ID', 93)
  }
  addGroup(/\b(?:Passport)(?:\s*(?:No\.?|Number))?(?:\s+of[^\n:]{0,80})?\s*[:#-]?\s*([A-Z]{1,2}\d{6,8})\b/gi, 'PASSPORT', 92)

  for (const match of text.matchAll(new RegExp(`\\b(?:${IBAN_COUNTRIES})\\d{2}[A-Z0-9]{10,30}\\b`, 'gi'))) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'IBAN', 95)
  }

  for (const match of text.matchAll(/\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]\b/g)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'TAX_ID', 91)
  }
  for (const match of text.matchAll(/\b(?:DE\d{9}|GB(?:\d{9}|\d{12})|FR[A-Z0-9]{2}\d{9}|NL\d{9}B\d{2}|IT\d{11}|ES[A-Z0-9]\d{7}[A-Z0-9])\b/gi)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'TAX_ID', 90)
  }
  for (const match of text.matchAll(/\b\d{2}-\d{7}\b/g)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'TAX_ID', 89)
  }
  addGroup(/\b(?:TRN|VAT|GSTIN|GST|EIN|ABN|Tax\s+Registration(?:\s+Number)?)(?:\s*(?:No\.?|Number))?[\s:#-]*([A-Z0-9][A-Z0-9-]{7,18})\b/gi, 'TAX_ID', 88)

  addGroup(/\bSWIFT(?:\s*\/\s*BIC)?\s*[:#-]?\s*([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/g, 'SWIFT', 87)
  addGroup(/\b(?:ABA|routing(?:\s+number)?|RTN)[\s:#-]*(\d{9})\b/gi, 'BANK', 86)
  addGroup(/\b(?:sort\s*code)[\s:#-]*(\d{2}-\d{2}-\d{2})\b/gi, 'BANK', 86)
  for (const match of text.matchAll(/\b\d{2}-\d{2}-\d{2}\b/g)) {
    const before = text.slice(Math.max(0, (match.index ?? 0) - 24), match.index).toLowerCase()
    if (/sort|bank|account/.test(before) && match.index != null) add(match.index, match.index + match[0].length, 'BANK', 85)
  }
  addGroup(/\b(?:Bank\s+account|Account(?:\s+(?:No\.?|Number))?|A\/C|Acct\.?)(?:\s*\([^)\n]{0,24}\))?\s*[:#-]?\s*(\d{6,18})\b/gi, 'BANK', 84)

  for (const match of text.matchAll(/(?:\+|00)[1-9]\d{0,2}(?:[\s().-]*\d){6,14}\b/g)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'PHONE', 83)
  }
  for (const match of text.matchAll(/\b(?:\(?[2-9]\d{2}\)?[\s.-])\d{3}[\s.-]\d{4}\b/g)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'PHONE', 82)
  }
  for (const match of text.matchAll(/\b0(?:50|52|54|55|56|58)[\s-]?\d{3}[\s-]?\d{4}\b/g)) {
    if (match.index != null) add(match.index, match.index + match[0].length, 'PHONE', 82)
  }

  return hits
}

export function isInternationalPhone(value: string): boolean {
  return /^(?:\+|00)[1-9]\d{0,2}(?:[\s().-]*\d){6,14}$/.test(value.trim()) || /^\(?[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}$/.test(value.trim())
}

export function isAnyIban(value: string): boolean {
  return new RegExp(`^(?:${IBAN_COUNTRIES})\\d{2}[A-Z0-9]{10,30}$`, 'i').test(value.replace(/\s+/g, ''))
}
