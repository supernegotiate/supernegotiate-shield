const DEFAULTS = {
  shieldOn: true,
  pricingMode: 'scale',
  backendUrl: 'https://web-production-1d2d26c8.up.railway.app',
  customTerms: '',
}

const toggle = document.querySelector('#toggle')
const scale = document.querySelector('#scale')
const redact = document.querySelector('#redact')
const backend = document.querySelector('#backend')
const terms = document.querySelector('#terms')
const count = document.querySelector('#count')
const health = document.querySelector('#health')
const note = document.querySelector('#note')

init()

async function init() {
  const stored = { ...DEFAULTS, ...(await chrome.storage.local.get(null)) }
  backend.value = stored.backendUrl
  terms.value = stored.customTerms || ''
  paint(stored)
  await refreshCount()
  await checkHealth(stored.backendUrl)
  toggle.onclick = async () => {
    const next = !(await chrome.storage.local.get('shieldOn')).shieldOn
    await chrome.storage.local.set({ shieldOn: next })
    paint({ ...stored, shieldOn: next })
  }
  scale.onclick = () => chrome.storage.local.set({ pricingMode: 'scale' }).then(() => paint({ pricingMode: 'scale', shieldOn: toggle.classList.contains('on') }))
  redact.onclick = () => chrome.storage.local.set({ pricingMode: 'redact' }).then(() => paint({ pricingMode: 'redact', shieldOn: toggle.classList.contains('on') }))
  backend.onchange = async () => {
    const url = backend.value.trim().replace(/\/$/, '')
    await chrome.storage.local.set({ backendUrl: url })
    try {
      const origin = new URL(url).origin
      if (chrome.permissions?.request) await chrome.permissions.request({ origins: [`${origin}/*`] }).catch(() => false)
    } catch {
      note.textContent = 'Enter a full URL, including https://'
      return
    }
    await checkHealth(url)
  }
  terms.onchange = () => chrome.storage.local.set({ customTerms: terms.value })
  document.querySelector('#clear').onclick = async () => {
    await chrome.storage.session.remove(['vault', 'sessionId'])
    await refreshCount()
    note.textContent = 'Vault cleared on this browser session.'
  }
}

function paint(state) {
  toggle.textContent = state.shieldOn ? 'On' : 'Off'
  toggle.classList.toggle('on', Boolean(state.shieldOn))
  scale.classList.toggle('on', state.pricingMode !== 'redact')
  redact.classList.toggle('on', state.pricingMode === 'redact')
}

async function refreshCount() {
  const stored = await chrome.storage.session.get('vault')
  const tokens = Object.keys(stored.vault?.tokens || {}).length
  count.textContent = `${tokens} token${tokens === 1 ? '' : 's'} in this session`
}

async function checkHealth(url) {
  health.textContent = 'Checking'
  health.className = 'health'
  try {
    const response = await fetch(`${url.replace(/\/$/, '')}/api/extension/health`)
    if (!response.ok) throw new Error('bad status')
    health.textContent = 'Connected'
    health.classList.add('ok')
  } catch {
    health.textContent = 'Offline'
    health.classList.add('bad')
    note.textContent = 'The on-page shield will use its local anonymizer until the backend answers.'
  }
}
