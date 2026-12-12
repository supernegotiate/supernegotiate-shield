import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { getSample } from '../src/engine'
import { buildApp } from '../src/server/app'

describe('shield API', () => {
  const apps: { close: () => Promise<void> }[] = []

  async function client() {
    const app = await buildApp()
    apps.push(app)
    let session = ''
    async function inject(method: string, url: string, payload?: string | Record<string, unknown>, headers: Record<string, string> = {}) {
      const response = (await app.inject({
        method: method as 'GET',
        url,
        payload,
        headers: {
          ...(session ? { 'x-sn-session': session } : {}),
          'x-sn-factor': '0.7341',
          ...headers,
        },
      })) as {
        statusCode: number
        body: string
        headers: Record<string, string | string[] | undefined>
        json: () => unknown
      }
      const next = response.headers['x-sn-session']
      if (typeof next === 'string') session = next
      const text = response.body
      const contentType = response.headers['content-type']
      const isJson = typeof contentType === 'string' && contentType.includes('json')
      const json: any = text && isJson ? response.json() : null
      return { status: response.statusCode, json, text, headers: response.headers }
    }
    return { inject }
  }

  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()))
  })

  it('allows the Chrome extension origin on the anonymize API', async () => {
    const { inject } = await client()
    const origin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop'
    const response = await inject('OPTIONS', '/api/v1/anonymize', undefined, {
      origin,
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'content-type, x-sn-session',
    })
    expect(response.status).toBe(204)
    expect(response.headers['access-control-allow-origin']).toBe(origin)
    expect(String(response.headers['access-control-allow-headers']).toLowerCase()).toContain('x-sn-session')
  })

  it('serves the privacy policy and store config', async () => {
    const { inject } = await client()
    const privacy = await inject('GET', '/privacy')
    expect(privacy.status).toBe(200)
    expect(privacy.text).toContain('Privacy policy')
    expect(privacy.text).toContain('support@supernegotiate.com')
    expect(privacy.text).toContain('12 December 2026')
    expect(privacy.text).toContain('chatgpt.com')
    expect(privacy.text).toContain('storage')
    const config = await inject('GET', '/api/config')
    expect(config.status).toBe(200)
    expect(config.json.privacyUrl).toBe('/privacy')
    expect(config.json.chromeWebStoreUrl === null || typeof config.json.chromeWebStoreUrl === 'string').toBe(true)
  })

  it('reports health', async () => {
    const { inject } = await client()
    const health = await inject('GET', '/api/health')
    expect(health.status).toBe(200)
    expect(health.json.ok).toBe(true)
  })

  it('anonymizes and deanonymizes through the session vault', async () => {
    const { inject } = await client()
    const original = 'Supplier: Al Noor Networks LLC IBAN AE070331234567890123456 phone +971 50 377 9120 quoted AED 48,500.00.'
    const masked = await inject('POST', '/api/v1/anonymize', { text: original, pricingMode: 'scale' })
    expect(masked.status).toBe(200)
    expect(masked.json.zeroLeak).toBe(true)
    expect(masked.json.sanitized).not.toContain('Al Noor')
    expect(masked.json.sanitized).not.toContain('AE070331234567890123456')
    expect(masked.json.sanitized).not.toContain('+971')
    expect(masked.json.sanitized).not.toContain('48,500')
    expect(masked.json.counts.SUPPLIER).toBeGreaterThan(0)
    expect(masked.json.counts.IBAN).toBe(1)
    const restored = await inject('POST', '/api/v1/deanonymize', { text: masked.json.sanitized })
    expect(restored.status).toBe(200)
    expect(restored.json.text).toBe(original)
  })

  it('proxies a demo chat completion and rehydrates the buyer-facing answer', async () => {
    const { inject } = await client()
    const sample = getSample('bid-sheet')!
    const response = await inject(
      'POST',
      '/api/v1/chat/completions',
      {
        model: 'shield-demo',
        messages: [{ role: 'user', content: `${sample.text}\n\nWhich supplier is lowest, and by what percent?` }],
      },
      { 'x-sn-mode': 'demo' },
    )
    expect(response.status).toBe(200)
    expect(response.json.object).toBe('chat.completion')
    expect(response.json.shield.zero_leak).toBe(true)
    expect(response.json.shield.provider).toBe('demo')
    const sent = response.json.shield.sanitized_messages.map((message: { content: string }) => message.content).join('\n')
    expect(sent).not.toContain('Rheinwerk')
    expect(sent).not.toContain('46,200')
    expect(sent).not.toContain('219-09-9999')
    expect(response.json.choices[0].message.content).toContain('Rheinwerk Systems GmbH')
    expect(response.json.choices[0].message.content).toContain('4.7%')
    expect(response.json.choices[0].message.content).not.toContain('[SUPPLIER_')
  })

  it('loads a sample, chats in the workspace, and writes a zero-leak audit row', async () => {
    const { inject } = await client()
    const loaded = await inject('POST', '/api/samples/bid-sheet/load')
    expect(loaded.status).toBe(200)
    expect(loaded.json.file.name).toContain('Bid')
    const chat = await inject('POST', '/api/chat', {
      message: 'Which supplier is the lowest priced, and what is the gap to the next bid?',
      provider: 'openai',
      demo: true,
      pricingMode: 'scale',
    })
    expect(chat.status).toBe(200)
    expect(chat.json.turn.inspector.zeroLeak).toBe(true)
    expect(chat.json.turn.inspector.sanitized).not.toContain('Hartwell')
    expect(chat.json.turn.inspector.sanitized).not.toContain('+44')
    expect(chat.json.turn.inspector.raw).not.toContain('Rheinwerk')
    expect(chat.json.turn.inspector.rehydrated).toContain('Rheinwerk Systems GmbH')
    expect(chat.json.turn.inspector.factor).toBeCloseTo(0.7341, 4)
    const originalSlice = chat.json.turn.inspector.entities.find((entity: { type: string }) => entity.type === 'SUPPLIER')
    expect(chat.json.turn.inspector.original.slice(originalSlice.start, originalSlice.end)).toBe(originalSlice.value)

    const audit = await inject('GET', '/api/audit')
    expect(audit.json.audits[0].zeroLeak).toBe(true)
    expect(audit.json.audits[0].pricingMode).toBe('scale')
    expect(audit.json.audits[0].filename).toContain('Bid')
    expect(audit.json.audits[0].entityCount).toBeGreaterThan(10)

    const csv = await inject('GET', '/api/audit?format=csv')
    expect(csv.status).toBe(200)
    expect(csv.text).toContain('zero_leak')
    expect(csv.text).toContain('scale')
  })

  it('accepts a csv upload and can answer from it', async () => {
    const { inject } = await client()
    const boundary = '----shieldtest'
    const csv = 'Supplier,Phone,Unit Price (AED),Qty\nQudra Facilities Management LLC,+971 52 660 1844,"420,000.00",4\n'
    const body = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"; filename="vendors.csv"',
      'Content-Type: text/csv',
      '',
      csv,
      `--${boundary}--`,
      '',
    ].join('\r\n')
    const uploaded = await inject('POST', '/api/upload', body, {
      'content-type': `multipart/form-data; boundary=${boundary}`,
    })
    expect(uploaded.status).toBe(200)
    expect(uploaded.json.file.name).toBe('vendors.csv')
    const chat = await inject('POST', '/api/chat', {
      message: 'Who is the supplier and what is the unit price?',
      provider: 'anthropic',
      demo: true,
      pricingMode: 'redact',
    })
    expect(chat.status).toBe(200)
    expect(chat.json.turn.inspector.sanitized).not.toContain('Qudra')
    expect(chat.json.turn.inspector.sanitized).not.toContain('+971')
    expect(chat.json.turn.inspector.sanitized).not.toContain('420,000')
    expect(chat.json.turn.inspector.rehydrated).toContain('Qudra Facilities Management LLC')
  })
})
