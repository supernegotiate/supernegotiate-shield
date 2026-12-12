import type { EntityType } from './types'
import { formatLike, normNum, round2 } from './money.js'

export function randomFactor(): number {
  const high = Math.random() < 0.5
  const raw = high ? 1.15 + Math.random() * 0.3 : 0.65 + Math.random() * 0.22
  return Math.round(raw * 10000) / 10000
}

/**
 * Session vault. Tokens are stable for a normalized value.
 * Scale mode keeps an exact literal map so the sanitized document restores byte-for-byte,
 * plus a numeric map so computed currency in a model reply can be divided back by the factor.
 */
export class Vault {
  readonly factor: number
  private counters: Record<string, number> = {}
  private valueToToken = new Map<string, string>()
  readonly tokenToValue = new Map<string, string>()
  /** Shielded literal → original literal, for prices written into the outbound text. */
  readonly exact = new Map<string, string>()
  /** Normalized scaled amount → original amount. */
  readonly scaledToOriginal = new Map<string, number>()
  /** Normalized original amounts that must not be divided again on the way back. */
  readonly originals = new Set<string>()

  constructor(factor?: number) {
    if (factor != null) {
      if (!Number.isFinite(factor) || factor <= 0.05 || factor >= 20) {
        throw new Error('Scale factor must be a finite number between 0.05 and 20.')
      }
      this.factor = round2(factor * 100) / 100 === factor ? factor : Math.round(factor * 10000) / 10000
    } else {
      this.factor = randomFactor()
    }
  }

  tokenFor(type: EntityType, key: string, display: string): string {
    const id = `${type}\0${normalizeKey(type, key)}`
    const existing = this.valueToToken.get(id)
    if (existing) return existing
    const n = (this.counters[type] ?? 0) + 1
    this.counters[type] = n
    const token = `[${type}_${n}]`
    this.valueToToken.set(id, token)
    this.tokenToValue.set(token, display)
    return token
  }

  /**
   * Scale a monetary amount and return the literal that should replace `slice`.
   * The same original amount always scales to the same shielded amount in this session.
   */
  scale(amount: number, slice: string): string {
    const canonical = round2(amount)
    let scaled = round2(canonical * this.factor)
    let emitted = formatLike(slice, scaled)
    for (let guard = 0; guard < 25; guard += 1) {
      const mapped = this.scaledToOriginal.get(normNum(scaled))
      const collision = (mapped != null && Math.abs(mapped - canonical) > 0.001) || (emitted === slice)
      const exact = this.exact.get(emitted)
      const literalClash = exact != null && exact !== slice && Math.abs((parseAmount(exact) ?? NaN) - canonical) > 0.001
      if (!collision && !literalClash) break
      scaled = round2(scaled + 0.01)
      emitted = formatLike(slice, scaled)
    }
    this.scaledToOriginal.set(normNum(scaled), canonical)
    this.originals.add(normNum(canonical))
    this.exact.set(emitted, slice)
    return emitted
  }

  recordOriginal(amount: number): void {
    this.originals.add(normNum(amount))
  }

  tokens(): { token: string; type: string; value: string }[] {
    return [...this.tokenToValue.entries()].map(([token, value]) => ({
      token,
      type: tokenType(token),
      value,
    }))
  }

  prices(): { shielded: string; original: string }[] {
    return [...this.exact.entries()].map(([shielded, original]) => ({ shielded, original }))
  }
}

export function createVault(factor?: number): Vault {
  return new Vault(factor)
}

export function tokenType(token: string): string {
  const match = token.match(/^\[(.+)_(\d+)\]$/)
  return match?.[1] ?? 'UNKNOWN'
}

function parseAmount(literal: string): number | null {
  const match = literal.match(/-?\d[\d,]*(?:\.\d+)?/)
  if (!match) return null
  const value = Number(match[0].replace(/,/g, ''))
  return Number.isFinite(value) ? value : null
}

export function normalizeKey(type: EntityType, value: string): string {
  if (type === 'PHONE') return phoneKey(value)
  if (type === 'EMAIL') return value.trim().toLowerCase()
  if (type === 'IBAN' || type === 'SWIFT') return value.replace(/\s+/g, '').toUpperCase()
  if (type === 'NATIONAL_ID') return value.replace(/\s+/g, '')
  if (type === 'PRICE' || type === 'AMOUNT') {
    const amount = value.replace(/[^\d.-]/g, '')
    return amount
  }
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function phoneKey(value: string): string {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.startsWith('0')) digits = `971${digits.slice(1)}`
  return digits
}
