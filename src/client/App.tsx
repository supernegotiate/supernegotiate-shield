import { useEffect, useRef, type DragEvent, type FormEvent, type KeyboardEvent } from 'react'
import type { ProviderId } from '../shared/types'
import { HighlightedText, WireText } from './highlight'
import { Markdown } from './markdown'
import { AuditPage, ApiPage, ExtensionPage, PolicyDrawer, SettingsPage } from './panels'
import { ShieldProvider, useShield } from './state'
import { ModelMark, PageHead, Pane, ShieldMark, label } from './ui'

const MODELS: { id: ProviderId; name: string; maker: string }[] = [
  { id: 'openai', name: 'ChatGPT', maker: 'OpenAI' },
  { id: 'anthropic', name: 'Claude', maker: 'Anthropic' },
  { id: 'gemini', name: 'Gemini', maker: 'Google' },
]

export function App() {
  return (
    <ShieldProvider>
      <Shell />
    </ShieldProvider>
  )
}

function Shell() {
  const shield = useShield()
  const active = shield.session?.turns.find((turn) => turn.id === shield.activeId) ?? shield.session?.turns.at(-1)
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <ShieldMark />
          <div>
            <div className="brand-kicker">SuperNegotiate</div>
            <div className="brand-name">Shield</div>
            <div className="badge">by SuperNegotiate</div>
          </div>
        </div>
        <nav className="nav">
          <NavButton id="workspace" label="Workspace" />
          <NavButton id="inspector" label="Inspector" />
          <NavButton id="audit" label="Audit log" />
          <NavButton id="api" label="API" />
          <NavButton id="extension" label="Extension" />
        </nav>
        <div className="side-actions">
          <button type="button" className="side-link" onClick={() => shield.setPolicyOpen(true)}>
            Shield policy
          </button>
          <button type="button" className={shield.view === 'settings' ? 'side-link on' : 'side-link'} onClick={() => shield.setView('settings')}>
            API keys
          </button>
          <a className="side-link" href="/privacy">
            Privacy
          </a>
        </div>
        <div className="side-foot">
          <span className="seal" />
          Vault sealed in server memory
          <small>{shield.session?.policy.pricingMode === 'redact' ? 'Redact mode' : 'Ratio-preserving scale'}</small>
        </div>
      </aside>
      <main className="main">
        {shield.error && (
          <div className="banner" role="alert">
            <span>{shield.error}</span>
            <button type="button" onClick={() => shield.setError(null)}>
              Dismiss
            </button>
          </div>
        )}
        {shield.view === 'workspace' && <Workspace />}
        {shield.view === 'inspector' && (
          <section className="page">
            <PageHead eyebrow="Live transparency" title="What left your network" copy="Original records stay here. The model only receives the sanitized payload." />
            {active ? <Inspector turn={active} wide /> : <p className="muted">Run a sample or ask a question to inspect a turn.</p>}
          </section>
        )}
        {shield.view === 'audit' && <AuditPage />}
        {shield.view === 'api' && <ApiPage />}
        {shield.view === 'extension' && <ExtensionPage />}
        {shield.view === 'settings' && <SettingsPage />}
      </main>
      {shield.policyOpen && <PolicyDrawer />}
    </div>
  )
}

function NavButton({ id, label }: { id: 'workspace' | 'inspector' | 'audit' | 'api' | 'extension'; label: string }) {
  const shield = useShield()
  return (
    <button type="button" className={shield.view === id ? 'nav-item active' : 'nav-item'} onClick={() => shield.setView(id)}>
      {label}
    </button>
  )
}

function Workspace() {
  const shield = useShield()
  const active = shield.session?.turns.find((turn) => turn.id === shield.activeId) ?? shield.session?.turns.at(-1)
  const threadRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = threadRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [shield.session?.turns.length, shield.busy])

  return (
    <div className="workspace">
      <section className="work">
        <header className="topbar">
          <div>
            <div className="kicker">AI anonymization layer for procurement</div>
            <h1>Ask with the shield up</h1>
          </div>
          <div className="controls">
            <div className="models" role="radiogroup" aria-label="Model">
              {MODELS.map((model) => {
                const ready = shield.session?.keys[model.id].set
                return (
                  <button
                    key={model.id}
                    type="button"
                    role="radio"
                    aria-checked={shield.provider === model.id}
                    className={shield.provider === model.id ? `model on ${model.id}` : `model ${model.id}`}
                    onClick={() => shield.setProvider(model.id)}
                  >
                    <ModelMark id={model.id} />
                    <span>
                      <strong>{model.name}</strong>
                      <small>
                        {model.maker}
                        {!shield.demo && (ready ? ' · key ready' : ' · key missing')}
                      </small>
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="toggles">
              <button type="button" className={shield.demo ? 'pill on' : 'pill'} onClick={() => shield.setDemo(!shield.demo)} aria-pressed={shield.demo}>
                {shield.demo ? 'Demo mode' : 'Live keys'}
              </button>
              <PricingToggle />
            </div>
          </div>
        </header>
        {!shield.session?.turns.length && <SampleRow />}
        <div className="thread" ref={threadRef}>
          {!shield.session?.turns.length && !shield.busy && <EmptyState />}
          {shield.session?.turns.map((turn) => (
            <article key={turn.id} className={turn.id === active?.id ? 'turn on' : 'turn'}>
              <div className="ask">
                <div className="who">Buyer</div>
                <p>{turn.question}</p>
                {turn.filenames.length > 0 && <div className="file-pills">{turn.filenames.map((name) => <span key={name}>{name}</span>)}</div>}
              </div>
              <div className="answer">
                <div className="who">
                  <ShieldMark small /> Shield briefing
                </div>
                <Markdown source={turn.inspector.rehydrated} />
                <div className="meta">
                  <button type="button" className={turn.inspector.zeroLeak ? 'leak ok' : 'leak bad'} onClick={() => { shield.setActiveId(turn.id); shield.setView('inspector') }}>
                    {turn.inspector.zeroLeak ? 'Zero-leak verified' : 'Leak blocked'}
                  </button>
                  <span>{entityLabel(turn.inspector.counts)}</span>
                  <span>{turn.inspector.demo ? 'Demo' : turn.inspector.model}</span>
                  <span>{turn.inspector.pricingMode === 'scale' ? 'Ratio scale' : 'Redacted prices'}</span>
                  <span>{turn.inspector.latencyMs} ms</span>
                  <button type="button" className="text-btn" onClick={() => shield.setActiveId(turn.id)}>
                    Inspect this turn
                  </button>
                </div>
              </div>
            </article>
          ))}
          {shield.busy && <div className="pending">{shield.busy}</div>}
        </div>
        <Composer />
      </section>
      <aside className="rail">
        {active ? <Inspector turn={active} /> : <InspectorEmpty />}
      </aside>
    </div>
  )
}

function entityLabel(counts: Record<string, number>) {
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0)
  return `${total} shielded`
}

function PricingToggle() {
  const shield = useShield()
  const mode = shield.session?.policy.pricingMode ?? 'scale'
  async function setMode(pricingMode: 'scale' | 'redact') {
    if (!shield.session) return
    await shield.savePolicy({ ...shield.session.policy, pricingMode })
  }
  return (
    <div className="seg" role="group" aria-label="Pricing protection">
      <button type="button" className={mode === 'scale' ? 'on' : ''} onClick={() => setMode('scale')}>
        Ratio scale
      </button>
      <button type="button" className={mode === 'redact' ? 'on' : ''} onClick={() => setMode('redact')}>
        Redact
      </button>
    </div>
  )
}

function SampleRow() {
  const shield = useShield()
  if (!shield.samples.length) return null
  return (
    <div className="samples">
      {shield.samples.map((sample) => (
        <button key={sample.id} type="button" className="sample" onClick={() => shield.runSample(sample.id)} disabled={Boolean(shield.busy)}>
          <span className="kicker">{sample.eyebrow}</span>
          <strong>{sample.title}</strong>
          <em>{sample.filename}</em>
          <span>Shield & analyze</span>
        </button>
      ))}
    </div>
  )
}

function EmptyState() {
  return (
    <div className="empty">
      <div className="schematic" aria-hidden>
        <div className="record">
          <div className="record-top">
            <span>Procurement record</span>
            <b>ANONYMIZED</b>
          </div>
          <div><span>Supplier</span><i>[SUPPLIER_1]</i></div>
          <div><span>National ID</span><i>[NATIONAL_ID_1]</i></div>
          <div><span>IBAN</span><i>[IBAN_1]</i></div>
          <div><span>Unit price</span><i>scaled</i></div>
        </div>
        <div className="beam" />
        <div className="shield-node">
          <ShieldMark />
          <span>Shield</span>
        </div>
        <div className="beam fan" />
        <div className="model-stack">
          <span>Claude</span>
          <span>Gemini</span>
          <span>ChatGPT</span>
        </div>
      </div>
      <h2>Supplier names, IDs, and prices stay inside the network.</h2>
      <p>
        Paste a bid, contract, or vendor email — or load a global procurement sample. Shield replaces sensitive fields with reversible tokens and, in ratio mode, scales every amount by a secret factor so the model can still rank bids.
      </p>
    </div>
  )
}

function Composer() {
  const shield = useShield()
  const inputRef = useRef<HTMLInputElement>(null)
  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void shield.send()
  }
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void shield.send()
    }
  }
  function onDrop(event: DragEvent) {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0]
    if (file) void shield.upload(file)
  }
  return (
    <form className="composer" onSubmit={onSubmit} onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
      {!!shield.session?.files.length && (
        <div className="attached">
          {shield.session.files.map((file) => (
            <span key={file.id}>
              {file.name}
              <button type="button" aria-label={`Remove ${file.name}`} onClick={() => shield.removeFile(file.id)}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <textarea
        value={shield.draft}
        onChange={(event) => shield.setDraft(event.target.value)}
        onKeyDown={onKey}
        placeholder="Paste a bid, contract, or supplier email — or ask about the attached file."
        rows={3}
      />
      <div className="composer-bar">
        <button type="button" className="ghost" onClick={() => inputRef.current?.click()}>
          Upload PDF, Excel, CSV, Word
        </button>
        <input
          ref={inputRef}
          type="file"
          hidden
          accept=".pdf,.xlsx,.xls,.csv,.docx,.txt,text/plain,text/csv,application/pdf"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void shield.upload(file)
            event.target.value = ''
          }}
        />
        <span className="hint">Enter to send</span>
        <button type="submit" className="send" disabled={Boolean(shield.busy) || !shield.draft.trim()}>
          Shield & ask
        </button>
      </div>
    </form>
  )
}

function Inspector({ turn, wide = false }: { turn: NonNullable<ReturnType<typeof useShield>['session']>['turns'][number]; wide?: boolean }) {
  const shield = useShield()
  const data = turn.inspector
  return (
    <div className={wide ? 'inspector wide' : 'inspector'}>
      <div className="inspector-head">
        <div>
          <div className="kicker">Shield inspector</div>
          {!wide && <h2>What left your network</h2>}
        </div>
        <button type="button" className={data.zeroLeak ? 'leak ok' : 'leak bad'}>
          {data.zeroLeak ? 'Zero-leak verified' : 'Not verified'}
        </button>
      </div>
      <ol className="pipeline">
        <li>Original</li>
        <li>Sanitized payload</li>
        <li>{data.demo ? 'Demo model' : data.model}</li>
        <li>Re-hydrated</li>
      </ol>
      <div className={wide ? 'grid-2' : 'stack'}>
        <Pane title="Stayed in your network" note="Original input" tone="paper">
          <HighlightedText text={data.original} entities={data.entities} />
        </Pane>
        <Pane title="Left the network" note="Sent to the model" tone="wire">
          <WireText text={data.sanitized} />
        </Pane>
        {wide && (
          <Pane title="Raw model reply" note="Tokens and shielded prices" tone="wire">
            <WireText text={data.raw} />
          </Pane>
        )}
        <Pane title="Shown to your team" note="Tokens and prices restored" tone="paper">
          <Markdown source={wide ? data.rehydrated : briefingLead(data.rehydrated)} />
        </Pane>
        {!wide && (
          <details className="raw-fold">
            <summary>Raw model reply</summary>
            <WireText text={data.raw} />
          </details>
        )}
      </div>
      <div className="legend">
        {Object.entries(data.counts).map(([type, count]) => (
          <span key={type} className={`ent ent-${type}`}>
            {label(type)} · {count}
          </span>
        ))}
      </div>
      <div className="vault">
        <div className="vault-head">
          <strong>Session token vault</strong>
          <button type="button" onClick={() => shield.setReveal(!shield.reveal)}>
            {shield.reveal ? 'Hide values' : 'Reveal values'}
          </button>
        </div>
        <p className="muted">
          Scale factor {shield.reveal ? `× ${data.factor.toFixed(4)}` : '× ••••'} · never included in the model payload. Same value keeps the same token for this session.
        </p>
        <div className="vault-table">
          <table>
            <thead>
              <tr>
                <th>Token</th>
                <th>Type</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              {data.vault.map((row) => (
                <tr key={row.token}>
                  <td className="mono">{row.token}</td>
                  <td>{label(row.type)}</td>
                  <td>{shield.reveal ? row.value : '••••••••'}</td>
                </tr>
              ))}
              {data.prices.slice(0, 12).map((row) => (
                <tr key={row.shielded}>
                  <td className="mono">{shield.reveal ? row.shielded : 'scaled price'}</td>
                  <td>Price</td>
                  <td>{shield.reveal ? row.original : '••••••••'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function briefingLead(text: string) {
  const lines: string[] = []
  for (const line of text.split('\n')) {
    if (line.startsWith('|')) break
    lines.push(line)
  }
  const lead = lines.join('\n').trim()
  return lead || text.slice(0, 500)
}

function InspectorEmpty() {
  return (
    <div className="inspector empty-rail">
      <div className="kicker">Shield inspector</div>
      <h2>Nothing has left the network yet.</h2>
      <p>After you ask, this column shows the original record, the exact payload sent to the model, and the restored answer.</p>
    </div>
  )
}
