import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DEFAULT_POLICY, type Policy } from '../engine/types'
import type { ProviderId, SessionView } from '../shared/types'
import { api } from './api'

export interface SampleMeta {
  id: string
  title: string
  eyebrow: string
  filename: string
  question: string
}

type View = 'workspace' | 'inspector' | 'audit' | 'api' | 'extension' | 'settings'

interface ShieldContextValue {
  view: View
  setView: (view: View) => void
  session: SessionView | null
  samples: SampleMeta[]
  provider: ProviderId
  setProvider: (provider: ProviderId) => void
  demo: boolean
  setDemo: (demo: boolean) => void
  activeId: string | null
  setActiveId: (id: string | null) => void
  draft: string
  setDraft: (draft: string) => void
  busy: string | null
  error: string | null
  setError: (error: string | null) => void
  reveal: boolean
  setReveal: (reveal: boolean) => void
  policyOpen: boolean
  setPolicyOpen: (open: boolean) => void
  refresh: () => Promise<void>
  send: (message?: string) => Promise<void>
  runSample: (id: string) => Promise<void>
  upload: (file: File) => Promise<void>
  removeFile: (id: string) => Promise<void>
  savePolicy: (policy: Policy) => Promise<void>
  saveKeys: (body: Record<string, unknown>) => Promise<void>
}

const ShieldContext = createContext<ShieldContextValue | null>(null)

export function ShieldProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<View>('workspace')
  const [session, setSession] = useState<SessionView | null>(null)
  const [samples, setSamples] = useState<SampleMeta[]>([])
  const [provider, setProvider] = useState<ProviderId>('openai')
  const [demo, setDemo] = useState(true)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reveal, setReveal] = useState(false)
  const [policyOpen, setPolicyOpen] = useState(false)

  const refresh = useCallback(async () => {
    const next = await api<SessionView>('/api/session')
    setSession(next)
    setActiveId((current) => current ?? next.turns.at(-1)?.id ?? null)
  }, [])

  useEffect(() => {
    Promise.all([refresh(), api<{ samples: SampleMeta[] }>('/api/samples')])
      .then(([, sampleResponse]) => setSamples(sampleResponse.samples))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not open the workspace.'))
  }, [refresh])

  const send = useCallback(
    async (message?: string) => {
      const text = (message ?? draft).trim()
      if (!text || !session) return
      setBusy('Shielding identifiers, then asking the model…')
      setError(null)
      setView('workspace')
      try {
        await api('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            message: text,
            provider,
            demo,
            pricingMode: session.policy.pricingMode,
            policy: session.policy,
          }),
        })
        const next = await api<SessionView>('/api/session')
        setSession(next)
        setActiveId(next.turns.at(-1)?.id ?? null)
        setDraft('')
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'The shielded request failed.')
      } finally {
        setBusy(null)
      }
    },
    [demo, draft, provider, session],
  )

  const runSample = useCallback(
    async (id: string) => {
      const sample = samples.find((item) => item.id === id)
      if (!sample || !session) return
      setBusy('Loading the sample inside the vault…')
      setError(null)
      setView('workspace')
      try {
        await api(`/api/samples/${id}/load`, { method: 'POST' })
        const current = await api<SessionView>('/api/session')
        setSession(current)
        setBusy('Shielding identifiers, then asking the model…')
        await api('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            message: sample.question,
            provider,
            demo,
            pricingMode: current.policy.pricingMode,
            policy: current.policy,
          }),
        })
        const next = await api<SessionView>('/api/session')
        setSession(next)
        setActiveId(next.turns.at(-1)?.id ?? null)
        setDraft('')
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'The sample could not be analyzed.')
      } finally {
        setBusy(null)
      }
    },
    [demo, provider, samples, session],
  )

  const upload = useCallback(
    async (file: File) => {
      setBusy(`Reading ${file.name}…`)
      setError(null)
      try {
        const body = new FormData()
        body.append('file', file)
        const response = await fetch('/api/upload', { method: 'POST', body, credentials: 'same-origin' })
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(payload.error || 'Upload failed.')
        await refresh()
        setDraft((current) => current || `What should I know about ${file.name}?`)
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Upload failed.')
      } finally {
        setBusy(null)
      }
    },
    [refresh],
  )

  const removeFile = useCallback(
    async (id: string) => {
      await api(`/api/session/files/${id}`, { method: 'DELETE' })
      await refresh()
    },
    [refresh],
  )

  const savePolicy = useCallback(
    async (policy: Policy) => {
      const saved = await api<{ policy: Policy }>('/api/session/policy', {
        method: 'PUT',
        body: JSON.stringify({ policy }),
      })
      setSession((current) => (current ? { ...current, policy: saved.policy } : current))
    },
    [],
  )

  const saveKeys = useCallback(async (body: Record<string, unknown>) => {
    await api('/api/session/keys', { method: 'PUT', body: JSON.stringify(body) })
    await refresh()
  }, [refresh])

  const value = useMemo<ShieldContextValue>(
    () => ({
      view,
      setView,
      session,
      samples,
      provider,
      setProvider,
      demo,
      setDemo,
      activeId,
      setActiveId,
      draft,
      setDraft,
      busy,
      error,
      setError,
      reveal,
      setReveal,
      policyOpen,
      setPolicyOpen,
      refresh,
      send,
      runSample,
      upload,
      removeFile,
      savePolicy,
      saveKeys,
    }),
    [activeId, busy, demo, draft, error, policyOpen, provider, refresh, removeFile, reveal, runSample, samples, saveKeys, savePolicy, send, session, upload, view],
  )

  return <ShieldContext.Provider value={value}>{children}</ShieldContext.Provider>
}

export function useShield() {
  const value = useContext(ShieldContext)
  if (!value) throw new Error('Shield context missing')
  return value
}

export const EMPTY_POLICY = DEFAULT_POLICY
