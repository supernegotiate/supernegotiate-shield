import { randomUUID } from 'node:crypto'
import { createVault, type Vault } from '../engine/vault'
import { DEFAULT_POLICY, normalizePolicy, type Policy } from '../engine/types'
import type { AuditEntry, InspectorPayload, ProviderId } from '../shared/types'

export interface StoredFile {
  id: string
  name: string
  text: string
}

export interface Turn {
  id: string
  at: string
  question: string
  filenames: string[]
  modelUser: string
  raw: string
  inspector: InspectorPayload
}

export interface Session {
  id: string
  createdAt: number
  vault: Vault
  policy: Policy
  keys: Partial<Record<ProviderId, string>>
  models: Record<ProviderId, string>
  files: StoredFile[]
  audits: AuditEntry[]
  turns: Turn[]
}

export function defaultModels(): Record<ProviderId, string> {
  return {
    openai: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    anthropic: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5',
    gemini: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  }
}

export function createSession(factor?: number): Session {
  return {
    id: randomUUID(),
    createdAt: Date.now(),
    vault: createVault(factor),
    policy: normalizePolicy(DEFAULT_POLICY),
    keys: {},
    models: defaultModels(),
    files: [],
    audits: [],
    turns: [],
  }
}

export function envKey(provider: ProviderId): string | undefined {
  const name = provider === 'openai' ? 'OPENAI_API_KEY' : provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY'
  const value = process.env[name]?.trim()
  return value || undefined
}

export function resolveKey(session: Session, provider: ProviderId): { key?: string; source: 'session' | 'environment' | null } {
  const sessionKey = session.keys[provider]?.trim()
  if (sessionKey) return { key: sessionKey, source: 'session' }
  const fromEnv = envKey(provider)
  if (fromEnv) return { key: fromEnv, source: 'environment' }
  return { source: null }
}

export function maskSecret(value: string): string {
  if (value.length <= 8) return '••••••••'
  return `${value.slice(0, 3)}…${value.slice(-4)}`
}
