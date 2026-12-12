import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { Policy } from '../engine/types'
import type { AuditEntry, ProviderId } from '../shared/types'
import { api } from './api'
import { label, PageHead } from './ui'
import { useShield } from './state'

const CATEGORIES: { key: keyof Policy['categories']; title: string; copy: string }[] = [
  { key: 'organizations', title: 'Organizations', copy: 'Supplier, vendor, and buyer legal names' },
  { key: 'people', title: 'People', copy: 'Contacts and signatories' },
  { key: 'contactChannels', title: 'Emails and phone numbers', copy: 'International numbers across every region' },
  { key: 'governmentIds', title: 'National and government IDs', copy: 'Passports, SSN, NIN, Emirates ID, and similar IDs' },
  { key: 'financialIds', title: 'Tax, bank, IBAN, and SWIFT', copy: 'EIN, VAT, GSTIN, ABN, TRN, routing numbers, sort codes' },
  { key: 'procurementRefs', title: 'Procurement refs', copy: 'PO, contract, RFQ, SKU, project codes' },
  { key: 'addresses', title: 'Addresses', copy: 'Sites and registered offices' },
  { key: 'pricing', title: 'Prices and amounts', copy: 'Redact, or scale by the session factor' },
]

export function PolicyDrawer() {
  const shield = useShield()
  const policy = shield.session?.policy
  const [phrase, setPhrase] = useState('')
  const [type, setType] = useState<Policy['customTerms'][number]['type']>('PROJECT')
  if (!policy) return null

  async function patch(next: Policy) {
    await shield.savePolicy(next)
  }

  return (
    <div className="drawer-back" onClick={() => shield.setPolicyOpen(false)}>
      <aside className="drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Shield policy">
        <header>
          <div className="kicker">Custom policy</div>
          <h2>What Shield must catch</h2>
          <button type="button" onClick={() => shield.setPolicyOpen(false)}>
            Close
          </button>
        </header>
        <p className="muted">Custom dictionary terms are always anonymized, even when their category is off.</p>
        <ul className="checks">
          {CATEGORIES.map((category) => (
            <li key={category.key}>
              <label>
                <input
                  type="checkbox"
                  checked={policy.categories[category.key]}
                  onChange={(event) =>
                    patch({
                      ...policy,
                      categories: { ...policy.categories, [category.key]: event.target.checked },
                    })
                  }
                />
                <span>
                  <strong>{category.title}</strong>
                  <small>{category.copy}</small>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <form
          className="term-form"
          onSubmit={(event) => {
            event.preventDefault()
            const next = phrase.trim()
            if (next.length < 2) return
            void patch({ ...policy, customTerms: [...policy.customTerms, { phrase: next, type }] })
            setPhrase('')
          }}
        >
          <label>
            Dictionary term
            <input value={phrase} onChange={(event) => setPhrase(event.target.value)} placeholder="Falcon Backbone" />
          </label>
          <label>
            Treat as
            <select value={type} onChange={(event) => setType(event.target.value as Policy['customTerms'][number]['type'])}>
              <option value="PROJECT">Project</option>
              <option value="SUPPLIER">Supplier</option>
              <option value="BUYER">Buyer</option>
              <option value="CONTACT">Contact</option>
              <option value="SKU">SKU</option>
            </select>
          </label>
          <button type="submit" className="send">
            Add term
          </button>
        </form>
        <div className="chips">
          {policy.customTerms.map((term) => (
            <button
              key={`${term.type}:${term.phrase}`}
              type="button"
              onClick={() => patch({ ...policy, customTerms: policy.customTerms.filter((item) => item !== term) })}
            >
              {term.phrase} · {label(term.type)} ×
            </button>
          ))}
        </div>
      </aside>
    </div>
  )
}

export function AuditPage() {
  const shield = useShield()
  const [query, setQuery] = useState('')
  const [provider, setProvider] = useState('all')
  const [mode, setMode] = useState('all')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const rows = useMemo(() => {
    return (shield.session?.audits ?? []).filter((row) => {
      if (provider !== 'all' && row.provider !== provider) return false
      if (mode !== 'all' && row.pricingMode !== mode) return false
      if (verifiedOnly && !row.zeroLeak) return false
      const hay = `${row.filename ?? ''} ${row.provider} ${row.model} ${row.route}`.toLowerCase()
      return hay.includes(query.trim().toLowerCase())
    })
  }, [mode, provider, query, shield.session?.audits, verifiedOnly])

  async function downloadJson() {
    const payload = await api<{ audits: AuditEntry[] }>('/api/audit')
    const blob = new Blob([JSON.stringify(payload.audits, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'supernegotiate-shield-audit.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="page">
      <PageHead
        eyebrow="Enterprise audit"
        title="Every shielded request"
        copy="Timestamp, model, file, redaction counts, pricing mode, latency, and whether the outbound payload was verified clean."
      />
      <div className="filters">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search file, model, route" />
        <select value={provider} onChange={(event) => setProvider(event.target.value)}>
          <option value="all">All providers</option>
          <option value="demo">Demo</option>
          <option value="openai">ChatGPT</option>
          <option value="anthropic">Claude</option>
          <option value="gemini">Gemini</option>
          <option value="anonymize">Anonymize API</option>
        </select>
        <select value={mode} onChange={(event) => setMode(event.target.value)}>
          <option value="all">All pricing modes</option>
          <option value="scale">Ratio scale</option>
          <option value="redact">Redact</option>
        </select>
        <label className="check-inline">
          <input type="checkbox" checked={verifiedOnly} onChange={(event) => setVerifiedOnly(event.target.checked)} />
          Zero-leak only
        </label>
        <button type="button" className="ghost" onClick={() => downloadJson()}>
          Export JSON
        </button>
        <a className="ghost linkish" href="/api/audit?format=csv">
          Export CSV
        </a>
      </div>
      <div className="table-wrap audit-wrap">
        <table className="audit">
          <thead>
            <tr>
              <th>When</th>
              <th>Provider</th>
              <th>File</th>
              <th>Shielded</th>
              <th>Pricing</th>
              <th>Latency</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                onClick={() => {
                  if (!row.turnId) return
                  shield.setActiveId(row.turnId)
                  shield.setView('inspector')
                }}
              >
                <td>{new Date(row.at).toLocaleString()}</td>
                <td>
                  {row.provider}
                  <small>{row.model}</small>
                </td>
                <td>{row.filename || '—'}</td>
                <td>
                  {row.entityCount}
                  <small>{Object.entries(row.counts).map(([type, count]) => `${label(type)} ${count}`).join(' · ')}</small>
                </td>
                <td>{row.pricingMode === 'scale' ? 'Ratio scale' : 'Redact'}</td>
                <td>{row.latencyMs} ms</td>
                <td>{row.zeroLeak && row.status === 'ok' ? <span className="leak ok">Zero-leak verified</span> : <span className="leak bad">{row.status}</span>}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={7}>No requests yet. Analyze a sample and they will appear here.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function ApiPage() {
  const [sample, setSample] = useState(
    'Supplier: Helios Compute Inc\nPhone: +1 (415) 555-0199\nEIN: 12-3456789\nIBAN: DE89370400440532013000\nUnit price: USD 48,500.00',
  )
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')
  const origin = typeof window === 'undefined' ? 'http://localhost:3000' : window.location.origin

  async function run() {
    setError('')
    try {
      const result = await api<{ sanitized: string; zeroLeak: boolean; counts: Record<string, number> }>('/api/v1/anonymize', {
        method: 'POST',
        body: JSON.stringify({ text: sample, pricingMode: 'scale' }),
      })
      setOutput(JSON.stringify({ zeroLeak: result.zeroLeak, counts: result.counts, sanitized: result.sanitized }, null, 2))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Request failed')
    }
  }

  return (
    <section className="page">
      <PageHead
        eyebrow="API proxy"
        title="Route procurement tools through Shield"
        copy="Anonymize, restore, or call an OpenAI-compatible chat completion. The vault stays on this server for the session."
      />
      <div className="endpoint-grid">
        <Endpoint method="POST" path="/api/v1/anonymize" copy="Replace sensitive procurement fields. Returns the payload that is safe to forward." />
        <Endpoint method="POST" path="/api/v1/deanonymize" copy="Restore tokens and unscale prices using the same session vault." />
        <Endpoint method="POST" path="/api/v1/chat/completions" copy="OpenAI-compatible proxy. User content is shielded before the model call and restored in the assistant message." />
      </div>
      <div className="code-grid">
        <pre>{`curl ${origin}/api/v1/anonymize \\
  -H 'content-type: application/json' \\
  -d '{"text":"Supplier: Helios Compute Inc USD 48,500.00","pricingMode":"scale"}'`}</pre>
        <pre>{`const res = await fetch('${origin}/api/v1/chat/completions', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    model: 'shield-demo',
    messages: [{ role: 'user', content: bidSheet }]
  })
})
const data = await res.json()
data.choices[0].message.content // re-hydrated
data.shield.sanitized_messages  // what the model saw
data.shield.zero_leak`}</pre>
        <pre>{`import urllib.request
req = urllib.request.Request(
    '${origin}/api/v1/deanonymize',
    data=b'{"text": "[SUPPLIER_1] AED 35,603.85"}',
    headers={'content-type': 'application/json'},
)
print(urllib.request.urlopen(req).read().decode())`}</pre>
      </div>
      <div className="try">
        <h2>Try anonymize</h2>
        <textarea value={sample} onChange={(event) => setSample(event.target.value)} rows={7} />
        <button type="button" className="send" onClick={() => run()}>
          POST /api/v1/anonymize
        </button>
        {error && <p className="banner">{error}</p>}
        {output && <pre>{output}</pre>}
      </div>
    </section>
  )
}

function Endpoint({ method, path, copy }: { method: string; path: string; copy: string }) {
  return (
    <article className="endpoint">
      <div>
        <b>{method}</b> <code>{path}</code>
      </div>
      <p>{copy}</p>
    </article>
  )
}

export function ExtensionPage() {
  const [storeUrl, setStoreUrl] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/config')
      .then((response) => response.json())
      .then((config: { chromeWebStoreUrl?: string | null }) => setStoreUrl(config.chromeWebStoreUrl || null))
      .catch(() => setStoreUrl(null))
  }, [])
  return (
    <section className="page">
      <PageHead
        eyebrow="Chrome and Edge"
        title="Stay inside ChatGPT, Claude, and Gemini"
        copy="The Shield bar sits on the composer. It tokenizes the message before Send, and puts real names and prices back into the model reply."
      />
      {storeUrl ? (
        <a className="send download" href={storeUrl} rel="noopener noreferrer">
          Add to Chrome
        </a>
      ) : (
        <p className="pending">Chrome Web Store listing pending — or preview unpacked.</p>
      )}
      <p className="muted">
        <a href="/privacy">Privacy policy</a>
        {storeUrl ? '' : ' · the Add to Chrome button appears here when CHROME_WEB_STORE_URL is set.'}
      </p>
      <a className="ghost linkish" href="/api/extension/download">
        Download unpacked preview (.zip)
      </a>
      <ol className="steps">
        <li>
          <strong>Unzip</strong>
          <span>Expand the preview zip. manifest.json must sit in that folder, not inside another folder.</span>
        </li>
        <li>
          <strong>Developer mode</strong>
          <span>Open chrome://extensions and turn on Developer mode.</span>
        </li>
        <li>
          <strong>Load unpacked</strong>
          <span>Choose the unzipped folder, then open chatgpt.com, claude.ai, or gemini.google.com.</span>
        </li>
      </ol>
      <p className="muted">
        With Shield On, press Enter or the site Send button. Shield file parses a PDF, Excel, CSV, Word, or text file and inserts the sanitized text. The popup clears the session vault. If the backend is unreachable, the extension uses its built-in anonymizer.
      </p>
    </section>
  )
}

export function SettingsPage() {
  const shield = useShield()
  const [openai, setOpenai] = useState('')
  const [anthropic, setAnthropic] = useState('')
  const [gemini, setGemini] = useState('')
  const [models, setModels] = useState({ openai: '', anthropic: '', gemini: '' })
  const [notice, setNotice] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    const body: Record<string, unknown> = { models: {} as Record<string, string> }
    if (openai.trim()) body.openai = openai.trim()
    if (anthropic.trim()) body.anthropic = anthropic.trim()
    if (gemini.trim()) body.gemini = gemini.trim()
    const modelMap = body.models as Record<string, string>
    if (models.openai.trim()) modelMap.openai = models.openai.trim()
    if (models.anthropic.trim()) modelMap.anthropic = models.anthropic.trim()
    if (models.gemini.trim()) modelMap.gemini = models.gemini.trim()
    await shield.saveKeys(body)
    setOpenai('')
    setAnthropic('')
    setGemini('')
    setNotice('Saved in server memory for this session.')
  }

  async function clear(provider: ProviderId) {
    await shield.saveKeys({ [provider]: '' })
    setNotice(`${provider} session key cleared.`)
  }

  const keys = shield.session?.keys
  return (
    <section className="page">
      <PageHead
        eyebrow="Bring your own key"
        title="Live model keys"
        copy="Demo mode works with no keys. A key stored here is held in server memory for this browser session and is not written to disk. If the field is empty, Shield uses the matching environment variable when one is set."
      />
      <form className="settings" onSubmit={save}>
        <KeyField name="OpenAI" hint={keys?.openai} value={openai} onChange={setOpenai} model={models.openai || shield.session?.models.openai || ''} onModel={(value) => setModels({ ...models, openai: value })} onClear={() => clear('openai')} />
        <KeyField name="Anthropic" hint={keys?.anthropic} value={anthropic} onChange={setAnthropic} model={models.anthropic || shield.session?.models.anthropic || ''} onModel={(value) => setModels({ ...models, anthropic: value })} onClear={() => clear('anthropic')} />
        <KeyField name="Gemini" hint={keys?.gemini} value={gemini} onChange={setGemini} model={models.gemini || shield.session?.models.gemini || ''} onModel={(value) => setModels({ ...models, gemini: value })} onClear={() => clear('gemini')} />
        <button type="submit" className="send">
          Save keys
        </button>
        {notice && <p className="muted">{notice}</p>}
      </form>
    </section>
  )
}

function KeyField({
  name,
  hint,
  value,
  onChange,
  model,
  onModel,
  onClear,
}: {
  name: string
  hint?: { set: boolean; hint: string | null; source: string | null }
  value: string
  onChange: (value: string) => void
  model: string
  onModel: (value: string) => void
  onClear: () => void
}) {
  return (
    <fieldset>
      <legend>{name}</legend>
      <p className="muted">{hint?.set ? `In use · ${hint.source} · ${hint.hint}` : 'No key stored'}</p>
      <label>
        API key
        <input type="password" autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Paste a key to replace the current one" />
      </label>
      <label>
        Model id
        <input value={model} onChange={(event) => onModel(event.target.value)} />
      </label>
      <button type="button" className="ghost" onClick={onClear}>
        Clear session key
      </button>
    </fieldset>
  )
}
