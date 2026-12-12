;(function (root) {
  const COMPANIES = ['Majid Al Futtaim', 'Emirates NBD', 'Deutsche Bank', 'BNP Paribas', 'DP World', 'Saudi Aramco', 'Etisalat', 'Ooredoo', 'Mobily', 'Huawei', 'Ericsson', 'Nokia', 'Cisco', 'Dell', 'Oracle', 'Microsoft', 'Accenture', 'Salesforce', 'Amazon', 'Google', 'Samsung', 'Sony', 'Toyota', 'Infosys', 'ADNOC', 'Aramco', 'Mashreq', 'Emaar', 'IBM', 'SAP', 'STC', 'HSBC', 'Barclays', 'Airbus', 'Siemens', 'Maersk', 'Petrobras', 'CEMEX', 'HP', 'du', 'e&', 'Zain']
  const PEOPLE = ['Mohammed', 'Muhammad', 'Mohamed', 'Abdullah', 'Gaurav', 'Rajesh', 'Priya', 'Fatima', 'Khalid', 'Ahmed', 'Omar', 'Sarah', 'Hassan', 'Layla', 'Rania', 'John', 'Maryam', 'Aisha', 'Wei', 'James', 'Emma']
  const DENY = new Set(['procurement', 'invoice', 'contract', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'dubai', 'usd', 'eur', 'gbp', 'aed', 'sku', '5g', 'team', 'the', 'quote', 'contact', 'vendor', 'supplier', 'dear', 'hello', 'hi', 'on', 'at', 'via', 'by', 'for', 'in', 'to', 'with', 'from', 'and', 'or'])
  const STOPS = new Set(['on', 'at', 'via', 'by', 'for', 'in', 'to', 'with', 'from', 'and', 'or'])

  function anonymize(text, options) {
    const pricingMode = options?.pricingMode === 'redact' ? 'redact' : 'scale'
    const factor = options?.factor || 0.7341
    const vault = { factor, tokens: { ...(options?.tokens || {}) }, prices: { ...(options?.prices || {}) }, originals: [...(options?.originals || [])] }
    const counters = countTokens(vault.tokens)
    let out = text
    const spans = []
    const add = (start, end, type) => {
      let value = text.slice(start, end).trimEnd()
      while (true) {
        const match = value.match(/^(.*\S)\s+([A-Za-z]+)$/)
        if (!match || !STOPS.has(match[2].toLowerCase())) break
        value = match[1]
      }
      end = start + value.length
      if (!value || DENY.has(value.toLowerCase())) return
      spans.push({ start, end, value, type })
    }
    for (const company of [...COMPANIES].sort((a, b) => b.length - a.length)) {
      const re = new RegExp(`(?<![A-Za-z0-9])${company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`, 'gi')
      for (const match of text.matchAll(re)) if (match.index != null) add(match.index, match.index + match[0].length, 'SUPPLIER')
    }
    for (const name of PEOPLE) {
      const re = new RegExp(`(?<![A-Za-z])${name}(?![A-Za-z])`, 'gi')
      for (const match of text.matchAll(re)) {
        if (match.index == null) continue
        const before = text.slice(Math.max(0, match.index - 24), match.index)
        const inContext = /(?:contact|from|dear|hi|hello|signed\s+by|vendor|supplier)\s+$/i.test(before)
        if (match[0][0] === match[0][0].toUpperCase() || inContext) add(match.index, match.index + match[0].length, 'CONTACT')
      }
    }
    for (const match of text.matchAll(/\b([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,6}\s+(?:LLC|Inc\.?|Ltd\.?|GmbH|PLC|Pte\s+Ltd|FZE|PJSC))\b/g)) {
      if (match.index != null) add(match.index, match.index + match[0].length, 'SUPPLIER')
    }
    for (const match of text.matchAll(/(?:\+|00)[1-9]\d{0,2}(?:[\s().-]*\d){6,14}\b/g)) {
      if (match.index != null) add(match.index, match.index + match[0].length, 'PHONE')
    }
    for (const match of text.matchAll(/\b\(?[2-9]\d{2}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g)) {
      if (match.index != null) add(match.index, match.index + match[0].length, 'PHONE')
    }
    for (const match of text.matchAll(/\b(?:DE\d{9}|GB\d{9}|[A-Z]{2}\d{2}[A-Z0-9]{10,30}|\d{2}-\d{7}|\d{3}-\d{2}-\d{4})\b/g)) {
      if (match.index == null) continue
      const type = /^\d{3}-\d{2}-\d{4}$/.test(match[0]) ? 'NATIONAL_ID' : /^[A-Z]{2}\d{2}/.test(match[0]) && match[0].length > 14 ? 'IBAN' : 'TAX_ID'
      add(match.index, match.index + match[0].length, type)
    }
    for (const match of text.matchAll(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi)) {
      if (match.index != null) add(match.index, match.index + match[0].length, 'EMAIL')
    }
    for (const match of text.matchAll(/\b784-\d{4}-\d{7}-\d\b/g)) {
      if (match.index != null) add(match.index, match.index + match[0].length, 'EMIRATES_ID')
    }
    for (const match of text.matchAll(/\bAE\d{21}\b/gi)) {
      if (match.index != null) add(match.index, match.index + match[0].length, 'IBAN')
    }
    for (const match of text.matchAll(/(?:USD|EUR|GBP|JPY|CNY|INR|CHF|AUD|CAD|SGD|AED|SAR|ZAR|BRL|MXN|SEK|NOK|DKK|KRW|\$|€|£|¥|₹)\s*\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|(?:USD|EUR|GBP|JPY|CNY|INR|CHF|AUD|CAD|SGD|AED|SAR|ZAR|BRL|MXN|SEK|NOK|DKK|KRW|\$|€|£|¥|₹)\s*\d+(?:\.\d{1,2})?|[$€£¥₹]\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?/gi)) {
      if (match.index != null) add(match.index, match.index + match[0].length, 'PRICE')
    }
    spans.sort((a, b) => a.start - b.start || b.end - a.end)
    const kept = []
    for (const span of spans) {
      if (kept.some((other) => span.start < other.end && other.start < span.end)) continue
      kept.push(span)
    }
    let cursor = 0
    out = ''
    for (const span of kept) {
      out += text.slice(cursor, span.start)
      out += replacement(span, vault, counters, pricingMode, factor)
      cursor = span.end
    }
    out += text.slice(cursor)
    const leaked = kept.filter((span) => span.value.length > 2 && out.includes(span.value))
    return { sanitized: out, zeroLeak: leaked.length === 0 && !/\+971/.test(out), vault, offline: true }
  }

  function replacement(span, vault, counters, pricingMode, factor) {
    if (span.type === 'PRICE') {
      const amount = Number(span.value.replace(/[^\d.]/g, ''))
      if (pricingMode === 'redact') return tokenFor(vault, counters, 'PRICE', span.value)
      const scaled = Math.round(amount * factor * 100) / 100
      const emitted = formatMoney(span.value, scaled)
      vault.prices[emitted] = span.value
      vault.originals.push(amount.toFixed(2))
      return emitted
    }
    return tokenFor(vault, counters, span.type, span.value)
  }

  function tokenFor(vault, counters, type, value) {
    const key = `${type}\0${value.toLowerCase()}`
    for (const [token, current] of Object.entries(vault.tokens)) {
      if (current.toLowerCase() === value.toLowerCase() && token.startsWith(`[${type}_`)) return token
    }
    counters[type] = (counters[type] || 0) + 1
    const token = `[${type}_${counters[type]}]`
    vault.tokens[token] = value
    vault._keys = vault._keys || {}
    vault._keys[key] = token
    return token
  }

  function countTokens(tokens) {
    const counters = {}
    for (const token of Object.keys(tokens)) {
      const match = token.match(/^\[(.+)_(\d+)\]$/)
      if (!match) continue
      counters[match[1]] = Math.max(counters[match[1]] || 0, Number(match[2]))
    }
    return counters
  }

  function formatMoney(sample, value) {
    const prefix = sample.match(/^(USD|EUR|GBP|JPY|CNY|INR|CHF|AUD|CAD|SGD|AED|SAR|ZAR|BRL|MXN|SEK|NOK|DKK|KRW|\$|€|£|¥|₹)/i)
    const [whole, cents] = Math.abs(value).toFixed(2).split('.')
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    const num = `${grouped}.${cents}`
    return prefix ? `${prefix[1].toUpperCase() === '$' ? '$' : prefix[1].toUpperCase()} ${num}` : num
  }

  function rehydrate(text, vault) {
    if (!vault) return text
    let out = text
    const tokens = Object.keys(vault.tokens || {}).sort((a, b) => b.length - a.length)
    for (const token of tokens) out = out.split(token).join(vault.tokens[token])
    const prices = Object.keys(vault.prices || {}).sort((a, b) => b.length - a.length)
    for (const shielded of prices) out = out.split(shielded).join(vault.prices[shielded])
    return out
  }

  root.ShieldFallback = { anonymize, rehydrate }
})(typeof globalThis !== 'undefined' ? globalThis : this)
