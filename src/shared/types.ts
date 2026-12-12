import type { EntityHit, Policy, PricingMode } from '../engine/types'

export type ProviderId = 'openai' | 'anthropic' | 'gemini'

export interface InspectorPayload {
  original: string
  sanitized: string
  raw: string
  rehydrated: string
  entities: EntityHit[]
  counts: Record<string, number>
  pricingMode: PricingMode
  factor: number
  vault: { token: string; type: string; value: string }[]
  prices: { shielded: string; original: string }[]
  zeroLeak: boolean
  findings: string[]
  provider: ProviderId | 'demo'
  model: string
  demo: boolean
  latencyMs: number
  filenames: string[]
}

export interface AuditEntry {
  id: string
  at: string
  provider: string
  model: string
  demo: boolean
  filename: string | null
  counts: Record<string, number>
  entityCount: number
  pricingMode: PricingMode
  latencyMs: number
  zeroLeak: boolean
  status: 'ok' | 'blocked' | 'error'
  route: string
  turnId?: string | null
}

export interface SessionFile {
  id: string
  name: string
  chars: number
}

export interface KeyHint {
  set: boolean
  hint: string | null
  source: 'session' | 'environment' | null
}

export interface SessionView {
  id: string
  policy: Policy
  files: SessionFile[]
  audits: AuditEntry[]
  turns: { id: string; at: string; question: string; filenames: string[]; inspector: InspectorPayload }[]
  keys: Record<ProviderId, KeyHint>
  models: Record<ProviderId, string>
}

export type { EntityHit, Policy, PricingMode }
