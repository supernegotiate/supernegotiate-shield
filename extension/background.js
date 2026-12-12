const DEFAULTS = {
  shieldOn: true,
  pricingMode: 'scale',
  backendUrl: 'https://web-production-1d2d26c8.up.railway.app',
  customTerms: '',
  showRaw: false,
}

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(null)
  await chrome.storage.local.set({ ...DEFAULTS, ...current })
})

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'shield-fetch') return
  fetch(message.url, {
    method: message.method || 'GET',
    headers: message.headers,
    body: message.body,
  })
    .then(async (response) => {
      sendResponse({
        ok: response.ok,
        status: response.status,
        session: response.headers.get('x-sn-session'),
        body: await response.text(),
      })
    })
    .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : 'Network error' }))
  return true
})
