const DEFAULTS = {
  shieldOn: true,
  pricingMode: 'scale',
  backendUrl: 'https://web-production-1d2d26c8.up.railway.app',
  customTerms: '',
  showRaw: false,
}

const COMPOSERS = [
  '#prompt-textarea',
  'div#prompt-textarea',
  'textarea[placeholder]',
  'div.ProseMirror[contenteditable="true"]',
  '[contenteditable="true"][role="textbox"]',
  'rich-textarea [contenteditable="true"]',
  '.ql-editor[contenteditable="true"]',
  'textarea',
]

const ASSISTANTS = [
  '[data-message-author-role="assistant"]',
  '[data-testid*="assistant"]',
  '.font-claude-message',
  'model-response',
  '.model-response-text',
  'message-content.model-response-text',
]

let settings = { ...DEFAULTS }
let vault = { factor: null, tokens: {}, prices: {} }
let sessionId = ''
let bypass = false
let bar

boot()

async function boot() {
  settings = { ...DEFAULTS, ...(await chrome.storage.local.get(null)) }
  const stored = await chrome.storage.session.get(['vault', 'sessionId'])
  vault = stored.vault || vault
  sessionId = stored.sessionId || ''
  mountBar()
  placeBar()
  observe()
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      for (const [key, change] of Object.entries(changes)) settings[key] = change.newValue
      renderBar()
      restoreVisible()
    }
    if (area === 'session' && changes.vault) {
      vault = changes.vault.newValue || { factor: null, tokens: {}, prices: {} }
      restoreVisible()
    }
    if (area === 'session' && changes.sessionId) sessionId = changes.sessionId.newValue || ''
  })
  window.addEventListener('resize', placeBar)
  window.addEventListener('scroll', placeBar, true)
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('click', onClick, true)
}

function mountBar() {
  bar = document.createElement('div')
  bar.id = 'sn-shield-bar'
  document.documentElement.appendChild(bar)
  bar.addEventListener('click', (event) => event.stopPropagation())
  bar.addEventListener('keydown', (event) => event.stopPropagation())
  renderBar()
}

function renderBar() {
  if (!bar) return
  const count = Object.keys(vault.tokens || {}).length
  bar.innerHTML = `
    <span class="sn-mark" aria-hidden="true"></span>
    <span class="sn-name">Shield</span>
    <button type="button" class="sn-toggle ${settings.shieldOn ? 'on' : ''}" data-act="toggle">${settings.shieldOn ? 'On' : 'Off'}</button>
    <span class="sn-seg">
      <button type="button" data-act="scale" class="${settings.pricingMode !== 'redact' ? 'on' : ''}">Ratio</button>
      <button type="button" data-act="redact" class="${settings.pricingMode === 'redact' ? 'on' : ''}">Redact</button>
    </span>
    <button type="button" class="sn-go" data-act="send">Shield & Send</button>
    <button type="button" class="sn-file" data-act="file">Shield file</button>
    <button type="button" class="sn-raw" data-act="raw">${settings.showRaw ? 'Restored' : 'Raw'}</button>
    <span class="sn-count" title="Tokens in this session">${count}</span>
    <span class="sn-status"></span>
  `
  bar.querySelector('[data-act="toggle"]').onclick = () => save({ shieldOn: !settings.shieldOn })
  bar.querySelector('[data-act="scale"]').onclick = () => save({ pricingMode: 'scale' })
  bar.querySelector('[data-act="redact"]').onclick = () => save({ pricingMode: 'redact' })
  bar.querySelector('[data-act="send"]').onclick = () => shieldAndSend()
  bar.querySelector('[data-act="file"]').onclick = () => pickFile()
  bar.querySelector('[data-act="raw"]').onclick = () => save({ showRaw: !settings.showRaw })
}

async function save(patch) {
  settings = { ...settings, ...patch }
  await chrome.storage.local.set(patch)
  renderBar()
}

function placeBar() {
  if (!bar) return
  const composer = findComposer()
  if (!composer) {
    bar.style.left = '50%'
    bar.style.top = 'auto'
    bar.style.bottom = '18px'
    bar.style.transform = 'translateX(-50%)'
    return
  }
  const rect = composer.getBoundingClientRect()
  bar.style.transform = 'translateX(-50%)'
  bar.style.left = `${rect.left + rect.width / 2}px`
  bar.style.bottom = 'auto'
  bar.style.top = `${Math.max(8, rect.top - 46)}px`
}

function findComposer() {
  const nodes = []
  for (const selector of COMPOSERS) nodes.push(...document.querySelectorAll(selector))
  const visible = nodes.filter((node) => {
    const rect = node.getBoundingClientRect()
    return rect.width > 80 && rect.height > 16 && rect.bottom > 0 && rect.top < window.innerHeight
  })
  visible.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)
  return visible[0] || null
}

function onKey(event) {
  if (!settings.shieldOn || bypass || event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  const composer = findComposer()
  if (!composer || (event.target !== composer && !composer.contains(event.target))) return
  event.preventDefault()
  event.stopPropagation()
  shieldAndSend()
}

function onClick(event) {
  if (!settings.shieldOn || bypass) return
  const button = event.target.closest?.('button')
  if (!button || bar?.contains(button) || !isSendButton(button)) return
  event.preventDefault()
  event.stopPropagation()
  shieldAndSend()
}

function isSendButton(button) {
  const label = `${button.getAttribute('aria-label') || ''} ${button.getAttribute('data-testid') || ''}`.toLowerCase()
  return label.includes('send')
}

async function shieldAndSend() {
  const composer = findComposer()
  if (!composer) return setStatus('No composer found')
  const original = readComposer(composer)
  if (!original.trim()) return setStatus('Nothing to shield')
  setStatus('Shielding…')
  const result = await shieldText(original)
  if (!result?.sanitized) return setStatus(result?.error || 'Shield failed')
  if (result.zeroLeak === false) return setStatus('Leak blocked')
  writeComposer(composer, result.sanitized)
  await remember(result)
  bypass = true
  const send = findSendButton(composer)
  if (send) send.click()
  else composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  setTimeout(() => {
    bypass = false
  }, 700)
  setStatus(result.offline ? 'Offline shield' : 'Shielded')
  renderBar()
}

function findSendButton(composer) {
  const root = composer.closest('form') || composer.parentElement?.parentElement || document
  return [...root.querySelectorAll('button')].find(isSendButton) || null
}

async function pickFile() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.pdf,.xlsx,.xls,.csv,.docx,.txt,text/plain,application/pdf'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    setStatus('Reading file…')
    const result = await shieldFile(file)
    const composer = findComposer()
    if (!composer || !result?.sanitized) return setStatus(result?.error || 'Could not shield the file')
    if (result.zeroLeak === false) return setStatus('File leak blocked')
    const current = readComposer(composer)
    writeComposer(composer, current.trim() ? `${current.trim()}\n\n${result.sanitized}` : result.sanitized)
    await remember(result)
    setStatus(`Shielded ${file.name}`)
    renderBar()
  }
  input.click()
}

async function shieldText(text) {
  const backend = await postJson('/api/v1/anonymize', {
    text,
    pricingMode: settings.pricingMode === 'redact' ? 'redact' : 'scale',
    policy: policyFromSettings(),
  })
  if (backend?.sanitized) return backend
  const local = globalThis.ShieldFallback.anonymize(text, {
    pricingMode: settings.pricingMode,
    factor: vault.factor || 0.7341,
    tokens: vault.tokens,
    prices: vault.prices,
  })
  local.error = backend?.error
  return local
}

async function shieldFile(file) {
  const url = `${trimUrl(settings.backendUrl)}/api/v1/files`
  const body = new FormData()
  body.append('file', file)
  try {
    const response = await fetch(url, { method: 'POST', headers: sessionHeaders(), body })
    const payload = await response.json()
    if (!response.ok) return { error: payload.error || 'Upload failed' }
    const session = response.headers.get('x-sn-session')
    if (session) sessionId = session
    return payload
  } catch {
    const text = await file.text().catch(() => '')
    if (!text) return { error: 'Backend unreachable and this file needs the server parser' }
    return globalThis.ShieldFallback.anonymize(text, { pricingMode: settings.pricingMode, factor: vault.factor || 0.7341, tokens: vault.tokens, prices: vault.prices })
  }
}

async function postJson(path, payload) {
  const url = `${trimUrl(settings.backendUrl)}${path}`
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...sessionHeaders() },
      body: JSON.stringify(payload),
    })
    const body = await response.json()
    if (!response.ok) return { error: body.error || `Shield returned ${response.status}` }
    const session = response.headers.get('x-sn-session')
    if (session) sessionId = session
    return body
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Backend unreachable' }
  }
}

function sessionHeaders() {
  return sessionId ? { 'x-sn-session': sessionId } : {}
}

function policyFromSettings() {
  const customTerms = String(settings.customTerms || '')
    .split(/[\n,]/)
    .map((phrase) => phrase.trim())
    .filter((phrase) => phrase.length >= 2)
    .map((phrase) => ({ phrase, type: 'PROJECT' }))
  return { pricingMode: settings.pricingMode === 'redact' ? 'redact' : 'scale', customTerms }
}

async function remember(result) {
  const incoming = result.vault || {}
  vault = { factor: incoming.factor ?? vault.factor, tokens: { ...vault.tokens }, prices: { ...vault.prices } }
  if (Array.isArray(incoming.tokens)) {
    for (const row of incoming.tokens) vault.tokens[row.token] = row.value
  } else if (incoming.tokens) Object.assign(vault.tokens, incoming.tokens)
  if (Array.isArray(incoming.prices)) {
    for (const row of incoming.prices) vault.prices[row.shielded] = row.original
  } else if (incoming.prices) Object.assign(vault.prices, incoming.prices)
  await chrome.storage.session.set({ vault, sessionId })
  restoreVisible()
}

function observe() {
  const observer = new MutationObserver(() => restoreVisible())
  observer.observe(document.body, { subtree: true, childList: true, characterData: true })
  restoreVisible()
}

function restoreVisible() {
  if (!vault) return
  const roots = new Set()
  for (const selector of ASSISTANTS) document.querySelectorAll(selector).forEach((node) => roots.add(node))
  if (!roots.size) return
  for (const root of roots) {
    if (bar?.contains(root)) continue
    restoreElement(root)
    root.dataset.shieldLive = settings.showRaw ? 'raw' : 'restored'
  }
}

function restoreElement(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) nodes.push(walker.currentNode)
  for (const node of nodes) {
    const parent = node.parentElement
    if (!parent || parent.closest('#sn-shield-bar')) continue
    const current = node.nodeValue || ''
    if (!parent.dataset.shieldRaw || tokenLike(current)) parent.dataset.shieldRaw = current
    const source = parent.dataset.shieldRaw || current
    const next = settings.showRaw ? source : globalThis.ShieldFallback.rehydrate(source, vault)
    if (next !== current) node.nodeValue = next
  }
}

function tokenLike(value) {
  return /\[[A-Z]+(?:_[A-Z]+)*_\d+\]/.test(value)
}

function readComposer(node) {
  return 'value' in node ? node.value : node.innerText
}

function writeComposer(node, text) {
  node.focus()
  if ('value' in node) {
    const proto = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')
    proto?.set?.call(node, text)
    node.dispatchEvent(new Event('input', { bubbles: true }))
    return
  }
  document.execCommand('selectAll', false)
  document.execCommand('insertText', false, text)
}

function setStatus(text) {
  const slot = bar?.querySelector('.sn-status')
  if (slot) slot.textContent = text
}

function trimUrl(url) {
  return String(url || DEFAULTS.backendUrl).replace(/\/$/, '')
}
