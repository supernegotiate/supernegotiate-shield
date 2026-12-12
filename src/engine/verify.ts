import { detectFreeTextNames, nameTypeLabel } from './lexicon'
import type { Policy } from './types'
import { CATEGORY_OF } from './types'
import { Vault } from './vault'

export interface LeakReport {
  ok: boolean
  findings: string[]
}

export function verifyZeroLeak(sanitized: string, vault: Vault, policy: Policy): LeakReport {
  const findings: string[] = []
  const seen = new Set<string>()
  const flag = (message: string) => {
    if (seen.has(message)) return
    seen.add(message)
    findings.push(message)
  }

  for (const [token, value] of vault.tokenToValue) {
    if (value.trim().length < 2) continue
    if (present(sanitized, value)) flag(`${token} original value is still in the payload`)
  }
  for (const term of policy.customTerms) {
    if (term.phrase.trim().length >= 2 && present(sanitized, term.phrase)) {
      flag(`Custom term "${term.phrase}" is still in the payload`)
    }
  }
  if (policy.categories.organizations || policy.categories.people) {
    for (const hit of detectFreeTextNames(sanitized)) {
      const category = CATEGORY_OF[hit.type]
      if (!policy.categories[category]) continue
      flag(`${nameTypeLabel(hit.type)} name "${hit.value}" is still in the payload`)
    }
  }
  for (const [shielded, original] of vault.exact) {
    if (original.trim().length < 4) continue
    if (shielded === original) continue
    if (present(sanitized, original)) flag(`Original price ${original} is still in the payload`)
  }

  if (policy.categories.governmentIds && /\b784-\d{4}-\d{7}-\d\b/.test(sanitized)) {
    flag('National ID pattern is still in the payload')
  }
  if (policy.categories.governmentIds && /\b\d{3}-\d{2}-\d{4}\b/.test(sanitized)) {
    flag('Social security number is still in the payload')
  }
  if (policy.categories.contactChannels && /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(sanitized)) {
    flag('Email address is still in the payload')
  }
  if (policy.categories.contactChannels && /(?:\+|00)[1-9]\d{0,2}(?:[\s().-]*\d){6,14}\b/.test(sanitized)) {
    flag('Phone number is still in the payload')
  }
  if (policy.categories.financialIds && /\b(?:AE|SA|DE|GB|FR|NL|ES|IT|CH)\d{2}[A-Z0-9]{10,30}\b/i.test(sanitized)) {
    flag('IBAN is still in the payload')
  }
  if (policy.categories.financialIds && /\b(?:DE\d{9}|GB\d{9}|FR[A-Z0-9]{2}\d{9}|\d{2}-\d{7})\b/i.test(sanitized)) {
    flag('Tax ID is still in the payload')
  }
  if (policy.categories.pricing && policy.pricingMode === 'redact' && /(?:USD|EUR|GBP|JPY|CNY|INR|CHF|AUD|CAD|SGD|AED|SAR|ZAR|BRL|MXN|SEK|NOK|DKK|KRW|\$|€|£|¥|₹)\s*\d/i.test(sanitized)) {
    flag('Currency amount is still in the payload while redact mode is on')
  }

  return { ok: findings.length === 0, findings }
}

function present(haystack: string, value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?<![A-Za-z0-9@])${escaped}(?![A-Za-z0-9])`, 'i')
  return re.test(haystack)
}
