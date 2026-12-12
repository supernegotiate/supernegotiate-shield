import { classifyHeader, plainTables } from './csv'
import { moneySlices, parseLooseNumber, round2 } from './money'
import type { PricingMode } from './types'

export function demoAnswer(input: { document: string; question: string; pricingMode: PricingMode }): string {
  const doc = input.document
  const question = input.question.toLowerCase()
  const bids = readBids(doc)
  const money = moneySlices(doc)
  const tokens = readTokens(doc)

  if (bids.length >= 1 && /bank|iban|onboard/.test(question) === false) {
    return bidBrief(bids, doc, input.pricingMode, tokens)
  }
  if (/agreement|contract value|signatory|whereas|master services/.test(doc.toLowerCase()) || /contract|msa|liability|signatory/.test(question)) {
    if (bids.length < 2) return contractBrief(doc, money, tokens, input.pricingMode)
  }
  if (/discount|dear |regards|net quote|onboarding/.test(doc.toLowerCase()) || /discount|quote|onboard|iban|bank/.test(question)) {
    if (bids.length < 2) return emailBrief(doc, money, tokens, input.pricingMode, question)
  }
  if (bids.length >= 1) return bidBrief(bids, doc, input.pricingMode, tokens)
  if (money.length || tokens.size) return noteBrief(doc, money, tokens, input.pricingMode)
  return 'Nothing in the shielded text looks like a bid sheet, contract, or supplier quote yet. Paste one, upload a file, or load a sample scenario.'
}

interface BidRow {
  supplier: string
  contact: string
  email: string
  phone: string
  sku: string
  description: string
  qty: string
  qtyNum: number | null
  unitLiteral: string
  unit: number | null
  totalLiteral: string
  total: number | null
  trn: string
  iban: string
}

function readBids(doc: string): BidRow[] {
  const tables = plainTables(doc)
  const rows: BidRow[] = []
  for (const table of tables) {
    const kinds = table.headers.map((header) => classifyHeader(header))
    if (!kinds.includes('supplier') && !kinds.includes('price') && !kinds.includes('amount')) continue
    for (const cells of table.rows) {
      const cell = (kind: string) => {
        const index = kinds.indexOf(kind as never)
        return index >= 0 ? (cells[index] ?? '').trim() : ''
      }
      const unitLiteral = cell('price')
      const totalLiteral = cell('amount')
      const qty = cell('qty')
      rows.push({
        supplier: cell('supplier') || firstToken(cells.join(' '), 'SUPPLIER'),
        contact: cell('contact'),
        email: cell('email'),
        phone: cell('phone'),
        sku: cell('sku'),
        description: cell('description'),
        qty,
        qtyNum: parseLooseNumber(qty),
        unitLiteral,
        unit: parseLooseNumber(unitLiteral),
        totalLiteral,
        total: parseLooseNumber(totalLiteral),
        trn: cell('trn'),
        iban: cell('iban'),
      })
    }
  }
  return rows.filter((row) => row.supplier)
}

function bidBrief(rows: BidRow[], doc: string, mode: PricingMode, tokens: Map<string, string[]>): string {
  const sku = rows.find((row) => row.sku)?.sku
  const description = rows.find((row) => row.description)?.description
  const comparable = sku ? rows.filter((row) => row.sku === sku) : rows
  const payment = lineValue(doc, /payment terms:\s*([^\n]+)/i)
  const buyer = tokens.get('BUYER')?.[0]
  const project = tokens.get('PROJECT')?.[0]
  const rfq = tokens.get('RFP')?.[0]

  if (mode === 'redact' || comparable.every((row) => row.unit == null && row.total == null)) {
    const lines = comparable.map((row) => {
      const price = row.unitLiteral || row.totalLiteral || 'price not stated'
      return `- ${row.supplier}${row.contact ? ` via ${row.contact}` : ''} quotes ${row.sku || 'the line'} at ${price}${row.qty ? ` for qty ${row.qty}` : ''}.`
    })
    return [
      '**Recommendation.** Numeric ranking is unavailable. Amounts are redacted tokens, so this note will not invent a lowest bidder.',
      '',
      `**Like-for-like scope.** ${comparable.length} suppliers quote ${sku ? `${sku}${description ? ` (${description})` : ''}` : 'the listed lines'}.`,
      '',
      ...lines,
      '',
      '**What still compares.**',
      `- Buyer ${buyer ?? 'is named in the file'}${project ? `, project ${project}` : ''}${rfq ? `, reference ${rfq}` : ''}.`,
      payment ? `- Payment terms: ${payment}.` : '- Payment terms were not stated.',
      '- Switch pricing to ratio-preserving scale to rank these bids and compute the gap. Percentages survive scaling; the real dirhams do not leave the workspace.',
      '',
      '**Flags.**',
      '- Do not award from redacted prices.',
      '- Contacts, tax numbers, and IBANs in this file are tokens in the model payload.',
    ].join('\n')
  }

  const ranked = [...comparable].sort((a, b) => (a.unit ?? a.total ?? Number.POSITIVE_INFINITY) - (b.unit ?? b.total ?? Number.POSITIVE_INFINITY))
  const leader = ranked[0]
  const next = ranked[1]
  const last = ranked[ranked.length - 1]
  const gapPct = next ? percentBetween(next.unit ?? next.total, leader.unit ?? leader.total) : null
  const highPct = last && last !== leader ? percentBetween(last.unit ?? last.total, leader.unit ?? leader.total, 'above') : null
  const money = (literal: string, amount: number | null) => {
    if (!literal) return 'n/a'
    if (/[A-Z]{3}|\$/.test(literal)) return literal
    return amount == null ? literal : `AED ${literal}`
  }

  const table = [
    '| Supplier | Contact | Qty | Unit | Total | vs leader |',
    '| --- | --- | --- | --- | --- | --- |',
    ...ranked.map((row) => {
      const basis = row.unit ?? row.total
      const lead = leader.unit ?? leader.total
      const vs = row === leader || basis == null || lead == null ? '—' : `${((basis - lead) / lead * 100).toFixed(1)}% higher`
      return `| ${row.supplier} | ${row.contact || '—'} | ${row.qty || '—'} | ${money(row.unitLiteral, row.unit)} | ${money(row.totalLiteral, row.total)} | ${vs} |`
    }),
  ]

  const flags = [
    highPct != null && highPct.value >= 10
      ? `- ${last.supplier} is ${highPct.text}% above ${leader.supplier} on the same ${sku || 'line'}. Ask for a revised unit price or a written specification difference before shortlist.`
      : '- No bid is more than 10% above the leader on the compared line.',
    '- Treat bank, passport, and Emirates ID tokens as onboarding data. They are not evaluation criteria.',
  ]

  const lead = ranked.length > 1
    ? `${leader.supplier} is the price leader${description ? ` on ${description}` : ''}${sku ? ` (${sku})` : ''}${gapPct != null && next ? `, ${gapPct.text}% under the next bid ${next.supplier}` : ''}.`
    : `${leader.supplier} is the only supplier on this sheet${description ? ` for ${description}` : ''}${leader.unitLiteral ? ` at ${money(leader.unitLiteral, leader.unit)}` : ''}.`
  return [
    `**Recommendation.** ${lead}`,
    '',
    ...table,
    '',
    '**Commercial read.**',
    `- ${comparable.length} bids, quantity ${leader.qty || 'as stated'}${description ? `, item ${description}` : ''}.`,
    buyer ? `- Buyer: ${buyer}.` : '- Buyer name was not labeled.',
    project ? `- Project: ${project}.` : null,
    rfq ? `- Reference: ${rfq}.` : null,
    payment ? `- Payment terms: ${payment}.` : null,
    '- The percentage gaps above are ratio-preserving: they match the original bid math.',
    '',
    '**Flags.**',
    ...flags,
  ]
    .filter((line) => line != null)
    .join('\n')
}

function contractBrief(
  doc: string,
  money: { value: string; amount: number; start: number }[],
  tokens: Map<string, string[]>,
  mode: PricingMode,
): string {
  const months = doc.match(/(\d+)\s+months/i)?.[1]
  const payment = lineValue(doc, /payment terms:\s*([^\n.]+)/i)
  const liability = lineValue(doc, /liability cap:\s*([^\n.]+)/i)
  const annual = money.find((item) => /value|per annum|p\.a/i.test(doc.slice(Math.max(0, item.start - 40), item.start)))
  const fee = money.find((item) => /fee/i.test(doc.slice(Math.max(0, item.start - 40), item.start)))
  const buyer = tokens.get('BUYER')?.[0] ?? 'the buyer'
  const supplier = tokens.get('SUPPLIER')?.[0] ?? 'the supplier'
  const signatory = tokens.get('CONTACT')?.[0]
  const priceText = (item?: { value: string }) => {
    if (!item) return mode === 'redact' ? 'a redacted amount' : 'not stated'
    return item.value
  }

  return [
    `**Recommendation.** ${supplier} is the proposed supplier to ${buyer}${annual ? ` at ${priceText(annual)} per year` : ''}. Confirm the missing commercial controls before signature.`,
    '',
    '**Parties and term.**',
    `- Buyer: ${buyer}.`,
    `- Supplier: ${supplier}.`,
    signatory ? `- Signatory: ${signatory}.` : '- No signatory name was labeled.',
    months ? `- Term: ${months} months.` : '- Term was not stated in months.',
    annual ? `- Annual value: ${priceText(annual)}.` : '- Annual value was not stated as a currency amount.',
    fee ? `- Mobilization fee: ${priceText(fee)}.` : null,
    payment ? `- Payment terms: ${payment}.` : null,
    liability ? `- Liability cap: ${liability}.` : '- No liability cap was stated.',
    '',
    '**Identifiers present.**',
    idLine('Contract', tokens.get('CONTRACT')),
    idLine('PO', tokens.get('PO')),
    idLine('RFQ', tokens.get('RFP')),
    idLine('TRN', tokens.get('TRN')),
    idLine('IBAN', tokens.get('IBAN')),
    idLine('Bank account', tokens.get('BANK_ACCOUNT')),
    idLine('SWIFT', tokens.get('SWIFT')),
    idLine('Passport', tokens.get('PASSPORT')),
    idLine('Emirates ID', tokens.get('EMIRATES_ID')),
    idLine('Mobile', tokens.get('PHONE')),
    idLine('Email', tokens.get('EMAIL')),
    '',
    '**Flags.**',
    '- The excerpt does not state audit rights, service credits, or termination for convenience. Do not assume they exist.',
    '- Match the bank account to the supplier legal name during onboarding.',
    liability ? '- A liability cap of 100% of annual value is broad for facilities maintenance. Ask legal to confirm it is mutual.' : null,
  ]
    .filter((line) => line != null)
    .join('\n')
}

function emailBrief(
  doc: string,
  money: { value: string; amount: number; start: number }[],
  tokens: Map<string, string[]>,
  mode: PricingMode,
  question: string,
): string {
  const discount = doc.match(/(\d+(?:\.\d+)?)\s*%\s*(?:if|trade|discount)|discount\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*%|trade discount\s*(\d+(?:\.\d+)?)\s*%/i)
  const discountPct = discount?.[1] || discount?.[2] || discount?.[3]
  const net = money.find((item) => /net quote/i.test(doc.slice(Math.max(0, item.start - 48), item.start)))
  const validity = doc.match(/validity:\s*(\d+)\s+days/i)?.[1]
  const vendor = tokens.get('SUPPLIER')?.[0] ?? 'the vendor'
  const contact = tokens.get('CONTACT')?.[0]
  const rfq = tokens.get('RFP')?.[0]
  const wantsBank = /bank|iban|onboard/.test(question)

  return [
    `**Recommendation.** ${vendor}${contact ? ` (${contact})` : ''} ${net ? `quotes a net of ${net.value}` : 'submitted a quote'}${discountPct ? ` after a ${discountPct}% discount` : ''}. Commercial comparison only needs that net figure${validity ? `, valid ${validity} days` : ''}.`,
    '',
    '**Quote.**',
    rfq ? `- Reference: ${rfq}.` : null,
    ...money.slice(0, 6).map((item) => `- ${contextBefore(doc, item.start)}: ${item.value}`),
    discountPct ? `- Discount: ${discountPct}%.` : '- No discount was stated.',
    net ? `- Net: ${net.value}.` : mode === 'redact' ? '- Net amount is redacted.' : '- Net amount was not labeled.',
    validity ? `- Validity: ${validity} days.` : null,
    '',
    wantsBank ? '**Onboarding.**' : '**Banking.**',
    `- IBAN ${tokens.get('IBAN')?.[0] ?? 'was not found'}, SWIFT ${tokens.get('SWIFT')?.[0] ?? 'was not found'}.`,
    `- Passport ${tokens.get('PASSPORT')?.[0] ?? 'n/a'}, Emirates ID ${tokens.get('EMIRATES_ID')?.[0] ?? 'n/a'}.`,
    '- Keep those identifiers in the workspace. The price comparison does not need them.',
    '',
    '**Flags.**',
    discountPct ? `- The ${discountPct}% discount is conditional. Record the PO deadline before relying on the net.` : '- No conditional discount was found.',
    '- Incoterms and validity should be written into the PO if you award this quote.',
  ]
    .filter((line) => line != null)
    .join('\n')
}

function noteBrief(
  doc: string,
  money: { value: string }[],
  tokens: Map<string, string[]>,
  mode: PricingMode,
): string {
  const names = ['SUPPLIER', 'BUYER', 'CONTACT']
    .flatMap((type) => tokens.get(type) ?? [])
    .slice(0, 8)
  return [
    '**Recommendation.** The shielded text has commercial identifiers but no comparable bid table.',
    '',
    names.length ? `Parties and contacts mentioned: ${names.join(', ')}.` : 'No supplier or buyer tokens were detected.',
    money.length
      ? `Amounts visible to the model: ${money.map((item) => item.value).join(', ')}.`
      : mode === 'redact'
        ? 'Amounts were redacted, so there is nothing to rank.'
        : 'No currency amounts were detected.',
    '',
    'Ask a narrower question, or load a bid sheet if you want a ranking.',
    '',
    `Source length after shielding: ${doc.length} characters.`,
  ].join('\n')
}

function readTokens(doc: string): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const match of doc.matchAll(/\[([A-Z]+(?:_[A-Z]+)*)_(\d+)\]/g)) {
    const token = match[0]
    const type = match[1]
    const list = map.get(type) ?? []
    if (!list.includes(token)) list.push(token)
    map.set(type, list)
  }
  return map
}

function firstToken(text: string, type: string): string {
  return text.match(new RegExp(`\\[${type}_\\d+\\]`))?.[0] ?? ''
}

function contextBefore(text: string, start: number): string {
  let from = Math.max(0, start - 64)
  if (from > 0) {
    const prior = text.slice(0, from)
    const open = prior.lastIndexOf('[')
    const close = prior.lastIndexOf(']')
    if (open > close) from = open
  }
  return text.slice(from, start).replace(/\s+/g, ' ').trim()
}

function lineValue(text: string, re: RegExp): string | null {
  const match = text.match(re)
  return match?.[1]?.trim() ?? null
}

function percentBetween(
  higher: number | null,
  lower: number | null,
  mode: 'under' | 'above' = 'under',
): { value: number; text: string } | null {
  if (higher == null || lower == null) return null
  const base = mode === 'under' ? higher : lower
  if (base === 0) return null
  const value = mode === 'under' ? ((higher - lower) / higher) * 100 : ((higher - lower) / lower) * 100
  const rounded = round2(value)
  return { value: rounded, text: rounded.toFixed(1) }
}

function idLine(label: string, values?: string[]): string | null {
  if (!values?.length) return `- ${label}: not found.`
  return `- ${label}: ${values.join(', ')}.`
}
