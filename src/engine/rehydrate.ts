import { formatLike, MONEY_PATTERN, normNum, parseLooseNumber, round2 } from './money'
import { Vault } from './vault'

/**
 * Restore a shielded string.
 * Tokens map back to the first-seen literal.
 * Price literals we wrote are swapped back exactly.
 * Currency the model computed (sums, gaps) is divided by the session factor.
 * Percentages are left alone, which keeps ratio-preserving comparisons intact.
 */
export function rehydrate(text: string, vault: Vault): string {
  // Prices first, tokens last. Token values can contain currency that must not be divided again.
  let out = replaceExactPrices(text, vault)
  if (vault.scaledToOriginal.size > 0) out = restoreComputedPrices(out, vault)
  out = replaceTokens(out, vault)
  return out
}

function replaceTokens(text: string, vault: Vault): string {
  const tokens = [...vault.tokenToValue.keys()].sort((a, b) => b.length - a.length)
  let out = text
  for (const token of tokens) {
    const value = vault.tokenToValue.get(token)
    if (value == null) continue
    out = out.split(token).join(value)
  }
  return out
}

function replaceExactPrices(text: string, vault: Vault): string {
  const keys = [...vault.exact.keys()].sort((a, b) => b.length - a.length)
  let out = text
  for (const emitted of keys) {
    const original = vault.exact.get(emitted)
    if (original == null) continue
    out = out.replace(boundaryPattern(emitted), original)
  }
  return out
}

function restoreComputedPrices(text: string, vault: Vault): string {
  return text.replace(MONEY_PATTERN, (match) => {
    const amount = parseLooseNumber(match)
    if (amount == null) return match
    const key = normNum(amount)
    if (closest(vault.originals, amount) <= 0.001) return match
    const scaled = lookupScaled(vault, amount)
    if (scaled != null) return formatLike(match, scaled)
    return formatLike(match, round2(amount / vault.factor))
  })
}

function lookupScaled(vault: Vault, amount: number): number | null {
  const direct = vault.scaledToOriginal.get(normNum(amount))
  if (direct != null) return direct
  let best: { dist: number; original: number } | null = null
  for (const [key, original] of vault.scaledToOriginal) {
    const dist = Math.abs(Number(key) - amount)
    if (!best || dist < best.dist) best = { dist, original }
  }
  if (best && best.dist <= 0.05) return best.original
  return null
}

function closest(values: Set<string>, amount: number): number {
  let best = Number.POSITIVE_INFINITY
  for (const key of values) {
    const dist = Math.abs(Number(key) - amount)
    if (dist < best) best = dist
  }
  return best
}

function boundaryPattern(literal: string): RegExp {
  const escaped = literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const left = /^\d/.test(literal) ? '(?<!\\d)' : ''
  const right = /\d$/.test(literal) ? '(?!\\d)' : ''
  return new RegExp(`${left}${escaped}${right}`, 'g')
}
