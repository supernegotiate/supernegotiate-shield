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
    flag('Emirates ID pattern is still in the payload')
  }
  if (policy.categories.contactChannels && /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(sanitized)) {
    flag('Email address is still in the payload')
  }
  if (policy.categories.contactChannels && /(?:\+971|00971)/.test(sanitized)) {
    flag('UAE phone number is still in the payload')
  }
  if (policy.categories.financialIds && /\bAE\d{21}\b/i.test(sanitized)) {
    flag('UAE IBAN is still in the payload')
  }
  if (policy.categories.pricing && policy.pricingMode === 'redact' && /(?:AED|USD|EUR|GBP|SAR|QAR|OMR|BHD|KWD|\$)\s*\d/i.test(sanitized)) {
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
