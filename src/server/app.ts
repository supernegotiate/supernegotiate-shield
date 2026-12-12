import { randomUUID } from 'node:crypto'
import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import multipart from '@fastify/multipart'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import { createReadStream, existsSync } from 'node:fs'
import path from 'node:path'
import { anonymize } from '../engine/anonymize'
import { getSample, SAMPLES } from '../engine/samples'
import { normalizePolicy, type PricingMode } from '../engine/types'
import { rehydrate } from '../engine/rehydrate'
import { verifyZeroLeak } from '../engine/verify'
import type { AuditEntry, InspectorPayload, ProviderId } from '../shared/types'
import { extractDocument, FileParseError } from './files'
import { privacyPolicyHtml } from './privacy'
import { complete, providerFromModel, ProviderError, type ChatMessage } from './llm'
import { createSession, maskSecret, resolveKey, type Session, type Turn } from './store'

const PROVIDERS: ProviderId[] = ['openai', 'anthropic', 'gemini']

export async function buildApp() {
  const sessions = new Map<string, Session>()
  const app = Fastify({
    logger: process.env.LOG_LEVEL === 'silent' ? false : { level: process.env.LOG_LEVEL || 'info', redact: ['req.headers.authorization', 'req.headers["x-api-key"]', 'req.headers["x-goog-api-key"]'] },
    bodyLimit: 2 * 1024 * 1024,
  })

  await app.register(cors, {
    origin: (origin, callback) => {
      callback(null, !origin || allowedOrigin(origin))
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'x-sn-session', 'x-sn-factor', 'x-sn-mode'],
  })
  await app.register(cookie)
  await app.register(multipart, { limits: { fileSize: 8 * 1024 * 1024, files: 4 } })

  function testFactor(req: FastifyRequest): number | undefined {
    if (process.env.SHIELD_TEST_HOOKS !== '1') return undefined
    const raw = headerString(req, 'x-sn-factor')
    if (!raw) return undefined
    const factor = Number(raw)
    return Number.isFinite(factor) ? factor : undefined
  }

  function touch(req: FastifyRequest, reply: FastifyReply): Session {
    const existingId = headerString(req, 'x-sn-session') || req.cookies?.sn_shield
    const existing = existingId ? sessions.get(existingId) : undefined
    const session = existing ?? createSession(testFactor(req))
    if (!existing) sessions.set(session.id, session)
    reply.setCookie('sn_shield', session.id, { path: '/', httpOnly: true, sameSite: 'lax' })
    reply.header('x-sn-session', session.id)
    return session
  }

  app.get('/api/health', async () => ({ ok: true, product: 'SuperNegotiate Shield' }))
  app.get('/api/config', async () => ({
    chromeWebStoreUrl: process.env.CHROME_WEB_STORE_URL?.trim() || null,
    privacyUrl: '/privacy',
    homepageUrl: 'https://web-production-1d2d26c8.up.railway.app',
  }))
  app.get('/privacy', async (_req, reply) => {
    reply.type('text/html; charset=utf-8')
    return privacyPolicyHtml()
  })
  app.get('/api/extension/health', async () => ({ ok: true, product: 'SuperNegotiate Shield' }))
  app.get('/api/extension/download', async (_req, reply) => {
    const zipPath = path.resolve(process.cwd(), 'dist/supernegotiate-shield-extension.zip')
    if (!existsSync(zipPath)) return reply.code(404).send({ error: 'Extension package is not built yet. Run npm run build.' })
    reply.header('content-disposition', 'attachment; filename="supernegotiate-shield-extension.zip"')
    reply.type('application/zip')
    return reply.send(createReadStream(zipPath))
  })

  app.get('/api/samples', async () => ({
    samples: SAMPLES.map(({ text: _text, ...sample }) => sample),
  }))

  app.get('/api/session', async (req, reply) => viewSession(touch(req, reply)))

  app.put<{ Body: { policy?: unknown; pricingMode?: PricingMode } }>('/api/session/policy', async (req, reply) => {
    const session = touch(req, reply)
    const body = req.body ?? {}
    session.policy = normalizePolicy({
      ...session.policy,
      ...(body.policy && typeof body.policy === 'object' ? (body.policy as object) : {}),
      pricingMode: body.pricingMode ?? (body.policy as { pricingMode?: PricingMode } | undefined)?.pricingMode ?? session.policy.pricingMode,
    })
    return { policy: session.policy }
  })

  app.put<{ Body: Partial<Record<ProviderId, string>> & { models?: Partial<Record<ProviderId, string>> } }>(
    '/api/session/keys',
    async (req, reply) => {
      const session = touch(req, reply)
      const body = req.body ?? {}
      for (const provider of PROVIDERS) {
        if (!(provider in body)) continue
        const value = body[provider]
        if (typeof value !== 'string' || value.trim() === '') delete session.keys[provider]
        else session.keys[provider] = value.trim()
      }
      if (body.models) {
        for (const provider of PROVIDERS) {
          const model = body.models[provider]
          if (typeof model === 'string' && model.trim()) session.models[provider] = model.trim().slice(0, 80)
        }
      }
      return { keys: keyHints(session), models: session.models }
    },
  )

  app.delete<{ Params: { id: string } }>('/api/session/files/:id', async (req, reply) => {
    const session = touch(req, reply)
    session.files = session.files.filter((file) => file.id !== req.params.id)
    return { files: session.files.map(fileView) }
  })

  app.post<{ Params: { id: string } }>('/api/samples/:id/load', async (req, reply) => {
    const sample = getSample(req.params.id)
    if (!sample) return reply.code(404).send({ error: 'Unknown sample.' })
    const session = touch(req, reply)
    session.files = [{ id: randomUUID(), name: sample.filename, text: sample.text.replace(/\r\n/g, '\n') }]
    return { file: fileView(session.files[0]), question: sample.question, title: sample.title }
  })

  app.get<{ Params: { id: string } }>('/api/samples/:id/download', async (req, reply) => {
    const sample = getSample(req.params.id)
    if (!sample) return reply.code(404).send({ error: 'Unknown sample.' })
    const type = sample.filename.endsWith('.csv') ? 'text/csv' : 'text/plain'
    reply.header('content-disposition', `attachment; filename="${sample.filename}"`)
    reply.type(type)
    return sample.text
  })

  app.post('/api/upload', async (req, reply) => {
    const session = touch(req, reply)
    const data = await req.file()
    if (!data) return reply.code(400).send({ error: 'Attach a file.' })
    const buffer = await data.toBuffer()
    try {
      const text = await extractDocument(data.filename, buffer)
      const file = { id: randomUUID(), name: data.filename || 'upload.txt', text }
      session.files.push(file)
      if (session.files.length > 8) session.files.shift()
      return { file: fileView(file) }
    } catch (error) {
      const message = error instanceof FileParseError ? error.message : 'Could not read that file.'
      return reply.code(400).send({ error: message })
    }
  })

  app.get<{ Querystring: { format?: string } }>('/api/audit', async (req, reply) => {
    const session = touch(req, reply)
    if (req.query.format === 'csv') {
      reply.header('content-disposition', 'attachment; filename="supernegotiate-shield-audit.csv"')
      reply.type('text/csv')
      return auditsToCsv(session.audits)
    }
    return { audits: session.audits }
  })

  app.post<{ Body: { text?: string; pricingMode?: PricingMode; policy?: unknown } }>('/api/v1/anonymize', async (req, reply) => {
    const session = touch(req, reply)
    const text = typeof req.body?.text === 'string' ? req.body.text : ''
    if (!text.trim()) return reply.code(400).send({ error: 'text is required' })
    if (req.body?.pricingMode || req.body?.policy) {
      session.policy = normalizePolicy({
        ...session.policy,
        ...(req.body.policy && typeof req.body.policy === 'object' ? (req.body.policy as object) : {}),
        pricingMode: req.body.pricingMode ?? session.policy.pricingMode,
      })
    }
    const result = anonymize(normalizeNewlines(text), session.vault, session.policy)
    const report = verifyZeroLeak(result.sanitized, session.vault, session.policy)
    recordAudit(session, auditFrom('anonymize', 'shield-vault', false, null, result.counts, session.policy.pricingMode, 0, report.ok, report.ok ? 'ok' : 'blocked', 'POST /api/v1/anonymize'))
    return {
      sanitized: result.sanitized,
      pricingMode: session.policy.pricingMode,
      entities: result.entities,
      counts: result.counts,
      zeroLeak: report.ok,
      findings: report.findings,
      sessionId: session.id,
      vault: vaultSnapshot(session),
    }
  })

  app.post('/api/v1/files', async (req, reply) => {
    const session = touch(req, reply)
    const data = await req.file()
    if (!data) return reply.code(400).send({ error: 'Attach a file.' })
    try {
      const text = await extractDocument(data.filename || 'upload.txt', await data.toBuffer())
      const result = anonymize(normalizeNewlines(text), session.vault, session.policy)
      const report = verifyZeroLeak(result.sanitized, session.vault, session.policy)
      recordAudit(session, auditFrom('anonymize', 'shield-file', false, data.filename || null, result.counts, session.policy.pricingMode, 0, report.ok, report.ok ? 'ok' : 'blocked', 'POST /api/v1/files'))
      return {
        filename: data.filename,
        sanitized: result.sanitized,
        counts: result.counts,
        zeroLeak: report.ok,
        findings: report.findings,
        sessionId: session.id,
        vault: vaultSnapshot(session),
      }
    } catch (error) {
      const message = error instanceof FileParseError ? error.message : 'Could not read that file.'
      return reply.code(400).send({ error: message })
    }
  })

  app.post<{ Body: { text?: string } }>('/api/v1/deanonymize', async (req, reply) => {
    const session = touch(req, reply)
    const text = typeof req.body?.text === 'string' ? req.body.text : ''
    if (!text.trim()) return reply.code(400).send({ error: 'text is required' })
    return { text: rehydrate(text, session.vault), sessionId: session.id }
  })

  app.post<{ Body: { model?: string; messages?: { role?: string; content?: string }[] } }>(
    '/api/v1/chat/completions',
    async (req, reply) => {
      const session = touch(req, reply)
      const started = Date.now()
      const incoming = (req.body?.messages ?? []).filter((message) => message && typeof message.content === 'string' && message.content.trim())
      if (!incoming.length) return reply.code(400).send({ error: { message: 'messages is required' } })
      const modelName = req.body?.model || 'shield-demo'
      const provider = providerFromModel(modelName)
      const forcedDemo = headerString(req, 'x-sn-mode') === 'demo'
      const key = resolveKey(session, provider)
      const demo = forcedDemo || modelName.includes('demo') || !key.key

      const sanitizedMessages: { role: 'user' | 'assistant' | 'system'; content: string; counts: Record<string, number> }[] = incoming.map((message) => {
        const role: 'user' | 'assistant' | 'system' = message.role === 'assistant' || message.role === 'system' ? message.role : 'user'
        const result = anonymize(normalizeNewlines(message.content ?? ''), session.vault, session.policy)
        return { role, content: result.sanitized, counts: result.counts }
      })
      const payload = sanitizedMessages.map((message) => message.content).join('\n\n')
      const report = verifyZeroLeak(payload, session.vault, session.policy)
      const counts = sanitizedMessages.reduce<Record<string, number>>((acc, message) => {
        for (const [type, count] of Object.entries(message.counts)) acc[type] = (acc[type] ?? 0) + count
        return acc
      }, {})
      if (!report.ok) {
        recordAudit(session, auditFrom(provider, modelName, demo, null, counts, session.policy.pricingMode, Date.now() - started, false, 'blocked', 'POST /api/v1/chat/completions'))
        return reply.code(422).send({ error: { message: 'Shield blocked the request. Sensitive values were still in the payload.', findings: report.findings } })
      }

      const lastUser = [...sanitizedMessages].reverse().find((message) => message.role === 'user')
      try {
        const completion = await complete({
          demo,
          provider,
          model: session.models[provider],
          apiKey: key.key,
          pricingMode: session.policy.pricingMode,
          document: lastUser?.content ?? payload,
          question: lastUser?.content ?? '',
          messages: sanitizedMessages.map(({ role, content }) => ({ role, content })),
        })
        const rehydrated = rehydrate(completion.text, session.vault)
        const latencyMs = Date.now() - started
        recordAudit(session, auditFrom(demo ? 'demo' : provider, completion.model, demo, null, counts, session.policy.pricingMode, latencyMs, true, 'ok', 'POST /api/v1/chat/completions'))
        return {
          id: `chatcmpl-${randomUUID()}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: demo ? 'shield-demo' : completion.model,
          choices: [{ index: 0, message: { role: 'assistant', content: rehydrated }, finish_reason: 'stop' }],
          shield: {
            zero_leak: true,
            pricing_mode: session.policy.pricingMode,
            provider: demo ? 'demo' : provider,
            entity_counts: counts,
            sanitized_messages: sanitizedMessages.map(({ role, content }) => ({ role, content })),
            findings: [],
          },
        }
      } catch (error) {
        const latencyMs = Date.now() - started
        recordAudit(session, auditFrom(provider, modelName, false, null, counts, session.policy.pricingMode, latencyMs, true, 'error', 'POST /api/v1/chat/completions'))
        const message = error instanceof ProviderError ? error.message : 'The model request failed.'
        return reply.code(502).send({ error: { message } })
      }
    },
  )

  app.post<{
    Body: { message?: string; provider?: ProviderId; demo?: boolean; pricingMode?: PricingMode; policy?: unknown }
  }>('/api/chat', async (req, reply) => {
    const session = touch(req, reply)
    const started = Date.now()
    const body = req.body ?? {}
    if (body.policy || body.pricingMode) {
      session.policy = normalizePolicy({
        ...session.policy,
        ...(body.policy && typeof body.policy === 'object' ? (body.policy as object) : {}),
        pricingMode: body.pricingMode ?? session.policy.pricingMode,
      })
    }
    const question = typeof body.message === 'string' ? body.message.trim() : ''
    if (!question) return reply.code(400).send({ error: 'Ask a question about the procurement file.' })
    const provider: ProviderId = PROVIDERS.includes(body.provider as ProviderId) ? (body.provider as ProviderId) : 'openai'
    const key = resolveKey(session, provider)
    const demo = body.demo !== false
    if (!demo && !key.key) {
      return reply.code(400).send({ error: `Add a ${providerName(provider)} API key in Settings, or turn Demo Mode back on.` })
    }

    const composed = compose(session, question)
    const report = verifyZeroLeak(composed.sanitized, session.vault, session.policy)
    const filenames = session.files.map((file) => file.name)
    if (!report.ok) {
      recordAudit(session, auditFrom(provider, 'blocked', demo, filenames.join(', ') || null, composed.counts, session.policy.pricingMode, Date.now() - started, false, 'blocked', 'POST /api/chat'))
      return reply.code(422).send({ error: 'Shield blocked this send. Sensitive values were still in the payload.', findings: report.findings })
    }

    const history: ChatMessage[] = session.turns.flatMap((turn) => [
      { role: 'user' as const, content: turn.modelUser },
      { role: 'assistant' as const, content: turn.raw },
    ])
    history.push({ role: 'user', content: composed.sanitized })

    try {
      const completion = await complete({
        demo,
        provider,
        model: session.models[provider],
        apiKey: demo ? undefined : key.key,
        pricingMode: session.policy.pricingMode,
        document: composed.document,
        question: composed.question,
        messages: history,
      })
      const rehydrated = rehydrate(completion.text, session.vault)
      const latencyMs = Date.now() - started
      const inspector: InspectorPayload = {
        original: composed.original,
        sanitized: composed.sanitized,
        raw: completion.text,
        rehydrated,
        entities: composed.entities,
        counts: composed.counts,
        pricingMode: session.policy.pricingMode,
        factor: session.vault.factor,
        vault: session.vault.tokens(),
        prices: session.vault.prices(),
        zeroLeak: true,
        findings: [],
        provider: demo ? 'demo' : provider,
        model: completion.model,
        demo,
        latencyMs,
        filenames,
      }
      const turn: Turn = {
        id: randomUUID(),
        at: new Date().toISOString(),
        question,
        filenames,
        modelUser: composed.sanitized,
        raw: completion.text,
        inspector,
      }
      session.turns.push(turn)
      if (session.turns.length > 40) session.turns.shift()
      recordAudit(session, { ...auditFrom(demo ? 'demo' : provider, completion.model, demo, filenames.join(', ') || null, composed.counts, session.policy.pricingMode, latencyMs, true, 'ok', 'POST /api/chat'), turnId: turn.id })
      return { turn: { id: turn.id, at: turn.at, question, filenames, inspector } }
    } catch (error) {
      const latencyMs = Date.now() - started
      recordAudit(session, auditFrom(provider, session.models[provider], false, filenames.join(', ') || null, composed.counts, session.policy.pricingMode, latencyMs, true, 'error', 'POST /api/chat'))
      const message = error instanceof ProviderError ? error.message : 'The model request failed.'
      return reply.code(502).send({ error: message })
    }
  })

  app.setErrorHandler((error, _req, reply) => {
    const status = typeof error === 'object' && error && 'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500
    const message = status >= 500 ? 'Something went wrong inside Shield.' : error instanceof Error ? error.message : 'Request failed.'
    reply.code(status).send({ error: message })
  })

  if (process.env.NODE_ENV === 'production') {
    const clientDir = path.resolve(process.cwd(), 'dist/client')
    if (existsSync(clientDir)) {
      await app.register(fastifyStatic, { root: clientDir })
      app.setNotFoundHandler((req, reply) => {
        if (req.url.startsWith('/api')) return reply.code(404).send({ error: 'Not found' })
        return reply.sendFile('index.html')
      })
    }
  }

  return app
}

function compose(session: Session, question: string) {
  const parts: string[] = []
  for (const file of session.files) {
    parts.push(`Attached file: ${file.name}\n\n${file.text}\n\n`)
  }
  parts.push(`Question:\n${question}`)
  let original = ''
  let sanitized = ''
  const entities = []
  let document = ''
  for (let i = 0; i < parts.length; i += 1) {
    const part = normalizeNewlines(parts[i])
    const result = anonymize(part, session.vault, session.policy)
    for (const entity of result.entities) {
      entities.push({ ...entity, start: entity.start + original.length, end: entity.end + original.length })
    }
    original += part
    sanitized += result.sanitized
    if (i < parts.length - 1) document += result.sanitized
  }
  const questionSanitized = sanitized.slice(document.length).replace(/^Question:\n/, '')
  const counts: Record<string, number> = {}
  for (const entity of entities) counts[entity.type] = (counts[entity.type] ?? 0) + 1
  return {
    original,
    sanitized,
    document: document.trim() ? document : questionSanitized,
    question: questionSanitized,
    entities,
    counts,
  }
}

function vaultSnapshot(session: Session) {
  return {
    factor: session.vault.factor,
    tokens: session.vault.tokens(),
    prices: session.vault.prices(),
  }
}

function allowedOrigin(origin: string): boolean {
  return /^(chrome-extension:\/\/[a-p]{32}|https:\/\/(chatgpt\.com|chat\.openai\.com|claude\.ai|gemini\.google\.com|web-production-1d2d26c8\.up\.railway\.app)|https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/.test(origin)
}

function viewSession(session: Session) {
  return {
    id: session.id,
    policy: session.policy,
    files: session.files.map(fileView),
    audits: session.audits,
    turns: session.turns.map((turn) => ({
      id: turn.id,
      at: turn.at,
      question: turn.question,
      filenames: turn.filenames,
      inspector: turn.inspector,
    })),
    keys: keyHints(session),
    models: session.models,
  }
}

function keyHints(session: Session) {
  return Object.fromEntries(PROVIDERS.map((provider) => {
    const resolved = resolveKey(session, provider)
    if (!resolved.key || !resolved.source) return [provider, { set: false, hint: null, source: null }]
    return [provider, {
      set: true,
      hint: resolved.source === 'environment' ? 'environment variable' : maskSecret(resolved.key),
      source: resolved.source,
    }]
  }))
}

function fileView(file: { id: string; name: string; text: string }) {
  return { id: file.id, name: file.name, chars: file.text.length }
}

function recordAudit(session: Session, entry: Omit<AuditEntry, 'id' | 'at'>) {
  session.audits.unshift({ ...entry, id: randomUUID(), at: new Date().toISOString() })
  if (session.audits.length > 300) session.audits.pop()
}

function auditFrom(
  provider: string,
  model: string,
  demo: boolean,
  filename: string | null,
  counts: Record<string, number>,
  pricingMode: PricingMode,
  latencyMs: number,
  zeroLeak: boolean,
  status: AuditEntry['status'],
  route: string,
): Omit<AuditEntry, 'id' | 'at'> {
  return {
    provider,
    model,
    demo,
    filename,
    counts,
    entityCount: Object.values(counts).reduce((sum, count) => sum + count, 0),
    pricingMode,
    latencyMs,
    zeroLeak,
    status,
    route,
  }
}

function auditsToCsv(audits: AuditEntry[]): string {
  const header = ['timestamp', 'provider', 'model', 'demo', 'filename', 'pricing_mode', 'entity_count', 'breakdown', 'latency_ms', 'zero_leak', 'status', 'route']
  const lines = audits.map((audit) => {
    const breakdown = Object.entries(audit.counts).map(([type, count]) => `${type}:${count}`).join(';')
    return [audit.at, audit.provider, audit.model, audit.demo, audit.filename ?? '', audit.pricingMode, audit.entityCount, breakdown, audit.latencyMs, audit.zeroLeak, audit.status, audit.route]
      .map(csvCell)
      .join(',')
  })
  return [header.join(','), ...lines].join('\n')
}

function csvCell(value: unknown): string {
  const text = String(value ?? '')
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function headerString(req: FastifyRequest, name: string): string | undefined {
  const value = req.headers[name]
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function providerName(provider: ProviderId): string {
  if (provider === 'anthropic') return 'Anthropic'
  if (provider === 'gemini') return 'Gemini'
  return 'OpenAI'
}
