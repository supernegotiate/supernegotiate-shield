import { classifyHeader, looksLikeTable, parseCsvLocated, renderCell, type HeaderKind, type LocatedCell } from './csv'
import { detectFreeTextNames } from './lexicon'
import { formatLike, moneySlices, parseLooseNumber } from './money'
import { CATEGORY_OF, countEntities, type AnonymizeResult, type EntityHit, type EntityType, type Policy } from './types'
import { Vault } from './vault'

interface Candidate {
  start: number
  end: number
  type: EntityType
  value: string
  priority: number
  fromCustom?: boolean
  amount?: number
}

interface Span {
  start: number
  end: number
  type: EntityType
  value: string
  replacement: string
  token: string
}

export function anonymize(text: string, vault: Vault, policy: Policy): AnonymizeResult {
  const source = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const blocks = splitBlocks(source)
  let sanitized = ''
  let cursor = 0
  const entities: EntityHit[] = []

  for (const block of blocks) {
    sanitized += source.slice(cursor, block.start)
    if (block.kind === 'table') {
      const table = anonymizeTable(block.text, block.start, vault, policy)
      sanitized += table.sanitized
      entities.push(...table.entities)
    } else {
      const prose = applyProse(block.text, vault, policy)
      sanitized += prose.sanitized
      for (const entity of prose.entities) {
        entities.push({ ...entity, start: entity.start + block.start, end: entity.end + block.start })
      }
    }
    cursor = block.end
  }
  sanitized += source.slice(cursor)

  return { sanitized, entities, counts: countEntities(entities) }
}

function splitBlocks(text: string): { kind: 'prose' | 'table'; start: number; end: number; text: string }[] {
  const lines: { start: number; end: number }[] = []
  let i = 0
  while (i <= text.length) {
    const nl = text.indexOf('\n', i)
    const end = nl === -1 ? text.length : nl
    lines.push({ start: i, end })
    if (nl === -1) break
    i = nl + 1
    if (i === text.length) break
  }

  const blocks: { kind: 'prose' | 'table'; start: number; end: number; text: string }[] = []
  let proseStart: number | null = null
  const flushProse = (until: number) => {
    if (proseStart == null || until <= proseStart) {
      proseStart = null
      return
    }
    blocks.push({ kind: 'prose', start: proseStart, end: until, text: text.slice(proseStart, until) })
    proseStart = null
  }

  let idx = 0
  while (idx < lines.length) {
    const line = text.slice(lines[idx].start, lines[idx].end)
    if (line.trim() === '') {
      if (proseStart == null) proseStart = lines[idx].start
      idx += 1
      continue
    }
    let j = idx
    while (j < lines.length && text.slice(lines[j].start, lines[j].end).trim() !== '') j += 1
    const runStart = lines[idx].start
    const runEnd = lines[j - 1].end
    const runText = text.slice(runStart, runEnd)
    const rows = parseCsvLocated(runText)
    if (looksLikeTable(rows)) {
      flushProse(runStart)
      blocks.push({ kind: 'table', start: runStart, end: runEnd, text: runText })
    } else if (proseStart == null) {
      proseStart = runStart
    }
    idx = j
  }
  flushProse(text.length)
  return blocks
}

function anonymizeTable(text: string, blockStart: number, vault: Vault, policy: Policy): { sanitized: string; entities: EntityHit[] } {
  const rows = parseCsvLocated(text)
  const header = rows[0]?.cells.map((cell) => classifyHeader(cell.value)) ?? []
  const replacements: { start: number; end: number; text: string }[] = []
  const entities: EntityHit[] = []

  for (let r = 1; r < rows.length; r += 1) {
    const row = rows[r]
    if (row.cells.every((cell) => cell.value.trim() === '')) continue
    for (let c = 0; c < row.cells.length; c += 1) {
      const cell = row.cells[c]
      if (!cell.value.trim()) continue
      const kind = header[c] ?? 'text'
      const result = anonymizeCell(cell, kind, text, vault, policy)
      if (!result) continue
      const quoted = text[cell.tokenStart] === '"'
      replacements.push({
        start: cell.tokenStart,
        end: cell.tokenEnd,
        text: renderCell(result.replacement, quoted),
      })
      for (const entity of result.entities) {
        entities.push({
          ...entity,
          start: blockStart + cell.valueStart + entity.start,
          end: blockStart + cell.valueStart + entity.end,
        })
      }
    }
  }

  return { sanitized: applyReplacements(text, replacements), entities }
}

interface CellResult {
  replacement: string
  entities: EntityHit[]
}

function anonymizeCell(cell: LocatedCell, kind: HeaderKind, _source: string, vault: Vault, policy: Policy): CellResult | null {
  const value = cell.value.trim()
  if (!value || /^\[[A-Z]+_\d+\]$/.test(value)) return null

  const strong = matchWholeCell(value)
  if (strong && enabled(policy, strong, false)) {
    const token = vault.tokenFor(strong, keyFor(strong, value), value)
    return { replacement: token, entities: [{ type: strong, token, value: cell.value, start: 0, end: cell.value.length }] }
  }

  if (kind === 'qty' || kind === 'description') {
    if (kind === 'description') return proseCell(cell.value, vault, policy)
    return null
  }

  if (kind === 'price' || kind === 'amount') {
    return moneyCell(cell.value, kind === 'amount' ? 'AMOUNT' : 'PRICE', vault, policy)
  }

  const mapped = HEADER_TYPE[kind]
  if (mapped && enabled(policy, mapped, false)) {
    if (kind === 'bank') {
      const compact = value.replace(/\s+/g, '')
      if (/^AE\d{21}$/i.test(compact)) return tokenCell(cell.value, 'IBAN', vault)
      if (/^\d{8,18}$/.test(compact)) return tokenCell(cell.value, 'BANK_ACCOUNT', vault)
      return proseCell(cell.value, vault, policy)
    }
    if (kind === 'text') return proseCell(cell.value, vault, policy)
    return tokenCell(cell.value, mapped, vault)
  }

  return proseCell(cell.value, vault, policy)
}

const HEADER_TYPE: Partial<Record<HeaderKind, EntityType>> = {
  supplier: 'SUPPLIER',
  buyer: 'BUYER',
  contact: 'CONTACT',
  email: 'EMAIL',
  phone: 'PHONE',
  emirates: 'EMIRATES_ID',
  passport: 'PASSPORT',
  sku: 'SKU',
  trn: 'TRN',
  iban: 'IBAN',
  po: 'PO',
  contract: 'CONTRACT',
  rfp: 'RFP',
  address: 'ADDRESS',
  project: 'PROJECT',
}

function tokenCell(value: string, type: EntityType, vault: Vault): CellResult {
  const token = vault.tokenFor(type, keyFor(type, value), value.trim())
  return {
    replacement: token,
    entities: [{ type, token, value, start: 0, end: value.length }],
  }
}

function moneyCell(value: string, type: 'PRICE' | 'AMOUNT', vault: Vault, policy: Policy): CellResult | null {
  if (!enabled(policy, type, false)) return null
  const amount = parseLooseNumber(value)
  if (amount == null) return proseCell(value, vault, policy)
  if (policy.pricingMode === 'redact') {
    const token = vault.tokenFor(type, `${type}:${amount.toFixed(2)}`, value.trim())
    vault.recordOriginal(amount)
    return { replacement: token, entities: [{ type, token, value, start: 0, end: value.length }] }
  }
  const emitted = vault.scale(amount, value.trim())
  return { replacement: emitted, entities: [{ type, token: emitted, value, start: 0, end: value.length }] }
}

function proseCell(value: string, vault: Vault, policy: Policy): CellResult | null {
  const prose = applyProse(value, vault, policy)
  if (prose.sanitized === value) return null
  return { replacement: prose.sanitized, entities: prose.entities }
}

function matchWholeCell(value: string): EntityType | null {
  const trimmed = value.trim()
  if (/^784-\d{4}-\d{7}-\d$/.test(trimmed)) return 'EMIRATES_ID'
  if (/^AE\d{21}$/i.test(trimmed.replace(/\s+/g, ''))) return 'IBAN'
  if (/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(trimmed)) return 'EMAIL'
  if (/^(?:\+971|00971|0)[\s-]?(?:50|52|54|55|56|58|2|3|4|6|7|9)[\s-]?\d{3}[\s-]?\d{4}$/.test(trimmed)) return 'PHONE'
  if (/^[A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?$/.test(trimmed)) return 'SWIFT'
  if (/^\d{15}$/.test(trimmed)) return 'TRN'
  return null
}

function applyProse(text: string, vault: Vault, policy: Policy): { sanitized: string; entities: EntityHit[] } {
  const candidates = collectCandidates(text, policy)
  const kept = resolveOverlaps(candidates)
  const spans: Span[] = []
  for (const candidate of kept) {
    const span = candidateToSpan(candidate, vault, policy)
    if (span) spans.push(span)
  }
  expandKnownValues(text, spans, vault, policy)
  spans.sort((a, b) => a.start - b.start || b.end - a.end)
  const disjoint = dropOverlaps(spans)
  const replacements = disjoint.map((span) => ({ start: span.start, end: span.end, text: span.replacement }))
  const entities: EntityHit[] = disjoint.map((span) => ({
    type: span.type,
    token: span.token,
    value: span.value,
    start: span.start,
    end: span.end,
  }))
  return { sanitized: applyReplacements(text, replacements), entities }
}

function collectCandidates(text: string, policy: Policy): Candidate[] {
  const found: Candidate[] = []
  const add = (candidate: Candidate | null) => {
    if (!candidate) return
    if (candidate.end <= candidate.start) return
    if (candidate.value.trim().length < 2) return
    found.push(candidate)
  }

  for (const term of [...policy.customTerms].sort((a, b) => b.phrase.length - a.phrase.length)) {
    const re = new RegExp(`\\b${escapeRegExp(term.phrase)}\\b`, 'gi')
    for (const match of text.matchAll(re)) {
      if (match.index == null) continue
      add({
        start: match.index,
        end: match.index + match[0].length,
        type: term.type,
        value: match[0],
        priority: 100,
        fromCustom: true,
      })
    }
  }

  addPattern(text, /\b784-\d{4}-\d{7}-\d\b/g, 'EMIRATES_ID', 96, add)
  addPattern(text, /\bAE\d{2}(?:\s?[A-Z0-9]{4}){4}\s?[A-Z0-9]{3}\b/gi, 'IBAN', 95, add)
  addPattern(text, /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, 'EMAIL', 94, add)
  addPattern(
    text,
    /(?:\+971|00971)[\s-]?(?:50|52|54|55|56|58|2|3|4|6|7|9)[\s-]?\d{3}[\s-]?\d{4}\b|\b0(?:50|52|54|55|56|58)[\s-]?\d{3}[\s-]?\d{4}\b/g,
    'PHONE',
    93,
    add,
  )

  addGroup(
    text,
    /\b(?:TRN|VAT|Tax\s+Registration(?:\s+Number)?)(?:\s*(?:No\.?|Number))?\s*[:#-]?\s*(\d{15})\b/gi,
    'TRN',
    90,
    add,
  )
  addGroup(
    text,
    /\bPassport(?:\s*(?:No\.?|Number))?(?:\s+of[^\n:]{0,80})?\s*[:#-]?\s*([A-Z]{1,2}\d{6,8})\b/gi,
    'PASSPORT',
    89,
    add,
  )
  addGroup(text, /\bSWIFT(?:\s*\/\s*BIC)?\s*[:#-]?\s*([A-Z]{6}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/g, 'SWIFT', 88, add)
  addGroup(
    text,
    /\b(?:Bank\s+account|Account(?:\s+(?:No\.?|Number))?|A\/C|Acct\.?)(?:\s*\([^)\n]{0,24}\))?\s*[:#-]?\s*(\d{8,18})\b/gi,
    'BANK_ACCOUNT',
    87,
    add,
  )
  addPattern(text, /\b(RF[PQX]-?[A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)\b/gi, 'RFP', 86, add, true)
  addPattern(text, /\b((?:MSA|CNT|CON|CTR)-[A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)\b/g, 'CONTRACT', 86, add, true)
  addGroup(
    text,
    /\bContract\s*(?:No\.?|Number|ID|Ref(?:erence)?)?\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)\b/gi,
    'CONTRACT',
    86,
    add,
  )
  addPattern(text, /\b(PO[-/][A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*|P\.O\.\s*[#:]?\s*[A-Z0-9][A-Z0-9/-]*\d[A-Z0-9/-]*)\b/gi, 'PO', 85, add, true)
  addPattern(text, /\b(SKU-[A-Z0-9][A-Z0-9-]{2,})\b/g, 'SKU', 80, add, true)

  for (const money of moneySlices(text)) {
    const before = text.slice(Math.max(0, money.start - 48), money.start).toLowerCase()
    const type: EntityType = /total|amount|value|fee|net quote|grand|per annum|\bp\.a\b/.test(before) ? 'AMOUNT' : 'PRICE'
    add({ start: money.start, end: money.end, type, value: money.value, priority: 70, amount: money.amount })
  }

  addGroup(
    text,
    /\b(?:Delivery\s+site|Registered\s+office|Address|Location)\s*(?::|-|at)\s+([^\n]{6,160})/gi,
    'ADDRESS',
    64,
    add,
  )
  addGroup(text, /\bProject\s*[:\-]\s*([A-Z][\w&'-]*(?:[ \t]+[A-Z][\w&'-]*){0,5})/g, 'PROJECT', 63, add)

  addLabeledParty(text, /\b(Buyer|Customer|Purchaser)\s*[:\-]\s*([A-Z][^,\n]{2,90}?)(?=,|\n|$)/g, 'BUYER', add)
  addLabeledParty(text, /\b(Supplier|Vendor|Bidder)\s*[:\-]\s*([A-Z][^,\n]{2,90}?)(?=,|\n|$)/g, 'SUPPLIER', add)
  addGroup(
    text,
    /\b(?:Contact|Signatory|Attention|Attn\.?|Prepared\s+by)\s*[:\-]\s*((?:Mr|Mrs|Ms|Dr)\.?\s+)?((?:[A-Z][a-z''.-]+[ \t]+){0,5}[A-Z][a-z''.-]+)/g,
    'CONTACT',
    76,
    add,
    2,
  )
  addGroup(text, /\bFrom:\s*([A-Z][a-z''.-]+(?:[ \t]+[A-Z][a-z''.-]+){1,4})\s*</g, 'CONTACT', 76, add)

  const org = /\b([A-Z][A-Za-z0-9&'’.-]*(?:[ \t]+[A-Z][A-Za-z0-9&'’.-]*){0,7}[ \t]+(?:P\.?J\.?S\.?C\.?|P\.?S\.?C\.?|L\.?L\.?C\.?|FZE|FZCO|FZ-LLC|W\.?L\.?L\.?|Ltd\.?|Limited|Inc\.?|PLC|GmbH|Corporation|Corp\.?))\b/g
  for (const match of text.matchAll(org)) {
    if (match.index == null) continue
    const value = match[1] ?? match[0]
    const start = match.index + match[0].indexOf(value)
    add({
      start,
      end: start + value.length,
      type: partyType(text, start),
      value,
      priority: 55,
    })
  }

  addGroup(
    text,
    /\b(?:Mr|Mrs|Ms|Dr)\.?\s+((?:[A-Z][a-z''.-]+[ \t]+){1,5}[A-Z][a-z''.-]+)/g,
    'CONTACT',
    48,
    add,
  )

  for (const hit of detectFreeTextNames(text)) {
    add({ start: hit.start, end: hit.end, type: hit.type, value: hit.value, priority: hit.priority })
  }

  return found
}

function addPattern(
  text: string,
  re: RegExp,
  type: EntityType,
  priority: number,
  add: (candidate: Candidate | null) => void,
  group = false,
) {
  for (const match of text.matchAll(re)) {
    if (match.index == null) continue
    const value = group ? (match[1] ?? match[0]) : match[0]
    if (!value) continue
    const local = match[0].lastIndexOf(value)
    const start = match.index + (local >= 0 ? local : 0)
    add({ start, end: start + value.length, type, value: text.slice(start, start + value.length), priority })
  }
}

function addGroup(
  text: string,
  re: RegExp,
  type: EntityType,
  priority: number,
  add: (candidate: Candidate | null) => void,
  groupIndex = 1,
) {
  const flagged = new RegExp(re.source, re.flags.includes('d') ? re.flags : `${re.flags}d`)
  for (const match of text.matchAll(flagged)) {
    const indices = match.indices?.[groupIndex]
    if (!indices) continue
    const [start, end] = indices
    let s = start
    let e = end
    let value = text.slice(s, e)
    const honorific = /^(?:Mr|Mrs|Ms|Dr)\.?\s+/i
    const stripped = value.match(honorific)
    if (stripped && type === 'CONTACT') {
      s += stripped[0].length
      value = text.slice(s, e)
    }
    while (e > s && /[,;:\s]/.test(text[e - 1] ?? '')) e -= 1
    value = text.slice(s, e)
    if (type === 'ADDRESS') {
      const cut = value.search(/,?\s*(?:TRN|IBAN|Passport|Emirates|mobile|email|SWIFT)\b/i)
      if (cut > 5) {
        value = value.slice(0, cut).replace(/[,;:\s]+$/, '')
        e = s + value.length
      }
      value = value.replace(/[.\s]+$/, '')
      e = s + value.length
    }
    add({ start: s, end: e, type, value, priority })
  }
}

function addLabeledParty(
  text: string,
  re: RegExp,
  type: 'BUYER' | 'SUPPLIER',
  add: (candidate: Candidate | null) => void,
) {
  const flagged = new RegExp(re.source, `${re.flags}d`)
  for (const match of text.matchAll(flagged)) {
    const indices = match.indices?.[2]
    if (!indices) continue
    let [start, end] = indices
    while (end > start && /[,;:\s]/.test(text[end - 1] ?? '')) end -= 1
    const value = text.slice(start, end).trim()
    start = end - value.length
    add({ start, end: start + value.length, type, value, priority: 78 })
  }
}

function partyType(text: string, start: number): 'SUPPLIER' | 'BUYER' {
  const before = text.slice(Math.max(0, start - 70), start).toLowerCase()
  if (/(buyer|customer|purchaser)\b[^.\n]{0,30}$/.test(before)) return 'BUYER'
  return 'SUPPLIER'
}

function resolveOverlaps(candidates: Candidate[]): Candidate[] {
  const sorted = [...candidates].sort((a, b) => b.priority - a.priority || b.end - b.start - (a.end - a.start) || a.start - b.start)
  const kept: Candidate[] = []
  const overlaps = (left: Candidate, right: Candidate) => left.start < right.end && right.start < left.end
  const org = (type: EntityType) => type === 'SUPPLIER' || type === 'BUYER'
  for (const candidate of sorted) {
    const blocking = kept.filter((other) => overlaps(candidate, other))
    if (blocking.length === 0) {
      kept.push(candidate)
      continue
    }
    const swallowed = blocking.filter((other) => other.type === 'CONTACT' && org(candidate.type) && other.start >= candidate.start && other.end <= candidate.end)
    if (swallowed.length === blocking.length && org(candidate.type)) {
      for (const inner of swallowed) kept.splice(kept.indexOf(inner), 1)
      kept.push(candidate)
    }
  }
  kept.sort((a, b) => a.start - b.start)
  return kept
}

function candidateToSpan(candidate: Candidate, vault: Vault, policy: Policy): Span | null {
  if (!enabled(policy, candidate.type, Boolean(candidate.fromCustom))) return null
  const value = candidate.value
  if (candidate.type === 'PRICE' || candidate.type === 'AMOUNT') {
    const amount = candidate.amount ?? parseLooseNumber(value)
    if (amount == null) return null
    if (policy.pricingMode === 'redact') {
      const token = vault.tokenFor(candidate.type, `${candidate.type}:${amount.toFixed(2)}`, value)
      vault.recordOriginal(amount)
      return { ...candidate, value, replacement: token, token }
    }
    const emitted = vault.scale(amount, value)
    return { ...candidate, value, replacement: emitted, token: emitted }
  }
  const display = value.trim()
  const token = vault.tokenFor(candidate.type, keyFor(candidate.type, display), display)
  return { start: candidate.start, end: candidate.end, type: candidate.type, value, replacement: token, token }
}

function expandKnownValues(text: string, spans: Span[], vault: Vault, policy: Policy) {
  const seeds = spans.filter((span) => span.token.startsWith('[') && ['SUPPLIER', 'BUYER', 'CONTACT', 'PROJECT', 'SKU'].includes(span.type))
  const unique = [...new Map(seeds.map((span) => [`${span.type}\0${span.value.toLowerCase()}`, span])).values()].sort(
    (a, b) => b.value.length - a.value.length,
  )
  for (const seed of unique) {
    if (seed.value.trim().length < 4) continue
    const re = new RegExp(`\\b${escapeRegExp(seed.value)}\\b`, 'gi')
    for (const match of text.matchAll(re)) {
      if (match.index == null) continue
      const start = match.index
      const end = start + match[0].length
      if (spans.some((span) => start < span.end && span.start < end)) continue
      const token = vault.tokenFor(seed.type, keyFor(seed.type, seed.value), seed.value)
      spans.push({ start, end, type: seed.type, value: match[0], replacement: token, token })
    }
  }
  void policy
}

function dropOverlaps(spans: Span[]): Span[] {
  const sorted = [...spans].sort((a, b) => a.start - b.start || b.end - a.end)
  const kept: Span[] = []
  let end = -1
  for (const span of sorted) {
    if (span.start < end) continue
    kept.push(span)
    end = span.end
  }
  return kept
}

function enabled(policy: Policy, type: EntityType, fromCustom: boolean): boolean {
  if (fromCustom) return true
  return policy.categories[CATEGORY_OF[type]]
}

function keyFor(type: EntityType, value: string): string {
  if (type === 'PRICE' || type === 'AMOUNT') return value
  return value
}

function applyReplacements(text: string, replacements: { start: number; end: number; text: string }[]): string {
  const sorted = [...replacements].sort((a, b) => b.start - a.start)
  let out = text
  for (const replacement of sorted) {
    out = out.slice(0, replacement.start) + replacement.text + out.slice(replacement.end)
  }
  return out
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export { formatLike }
