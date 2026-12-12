import nlp from 'compromise'
import type { EntityType } from './types'

export interface NameHit {
  start: number
  end: number
  type: 'SUPPLIER' | 'CONTACT'
  value: string
  priority: number
}

const COMPANIES = [
  'Majid Al Futtaim',
  'Emirates NBD',
  'Abu Dhabi Commercial Bank',
  'First Abu Dhabi Bank',
  'Saudi Aramco',
  'DP World',
  'Etisalat',
  'e&',
  'Ooredoo',
  'Mobily',
  'Huawei',
  'Ericsson',
  'Nokia',
  'Cisco',
  'Dell',
  'Oracle',
  'Microsoft',
  'Accenture',
  'ADNOC',
  'Aramco',
  'Mashreq',
  'Emaar',
  'DAMAC',
  'Vodafone',
  'Orange',
  'Siemens',
  'Schneider',
  'ABB',
  'IBM',
  'SAP',
  'STC',
  'MTN',
  'FAB',
  'ADCB',
  'HP',
  'du',
  'Zain',
  'Amazon',
  'Google',
  'Salesforce',
  'Intel',
  'Adobe',
  'Nvidia',
  'Boeing',
  'Honeywell',
  'Caterpillar',
  'FedEx',
  'Airbus',
  'Volkswagen',
  'Unilever',
  'Nestle',
  'Philips',
  'HSBC',
  'Barclays',
  'Deutsche Bank',
  'BNP Paribas',
  'Samsung',
  'Sony',
  'Toyota',
  'Infosys',
  'Reliance',
  'SoftBank',
  'Singtel',
  'Alibaba',
  'Tencent',
  'Maersk',
  'Petrobras',
  'CEMEX',
  'SABIC',
]

const PEOPLE = [
  'Mohammed',
  'Muhammad',
  'Mohamed',
  'Abdullah',
  'Abdulrahman',
  'Abdulaziz',
  'Gaurav',
  'Rajesh',
  'Priya',
  'Fatima',
  'Khalid',
  'Ahmed',
  'Omar',
  'Sarah',
  'Hassan',
  'Ibrahim',
  'Layla',
  'Leila',
  'Rania',
  'Mariam',
  'Maryam',
  'Aisha',
  'Ayesha',
  'Hamad',
  'Rashid',
  'Saeed',
  'Nasser',
  'Tariq',
  'Imran',
  'Karim',
  'Salem',
  'Zainab',
  'Amina',
  'Youssef',
  'Yusuf',
  'John',
  'James',
  'Robert',
  'Michael',
  'David',
  'William',
  'Richard',
  'Joseph',
  'Thomas',
  'Daniel',
  'Matthew',
  'Andrew',
  'Christopher',
  'Jennifer',
  'Jessica',
  'Emily',
  'Elizabeth',
  'Sarah',
  'Emma',
  'Olivia',
  'Sophia',
  'Anna',
  'Maria',
  'Laura',
  'Rachel',
  'Hannah',
  'Peter',
  'George',
  'Henry',
  'Samuel',
  'Benjamin',
  'Alexander',
  'Nicholas',
  'Jonathan',
  'Ryan',
  'Kevin',
  'Brian',
  'Jason',
  'Eric',
  'Stephen',
  'Patrick',
  'Nathan',
  'Adam',
  'Aaron',
  'Justin',
  'Megan',
  'Amanda',
  'Rebecca',
  'Victoria',
  'Grace',
  'Alice',
  'Claire',
  'Julia',
  'Natalie',
  'Samantha',
  'Michelle',
  'Angela',
  'Melissa',
  'Lisa',
  'Karen',
  'Susan',
  'Sandra',
  'Ashley',
  'Kimberly',
  'Sharon',
]

const SURNAMES = new Set(
  [
    'khan',
    'sharma',
    'patel',
    'singh',
    'kumar',
    'hashimi',
    'hashemi',
    'maktoum',
    'suwaidi',
    'nahyan',
    'nasser',
    'khoury',
    'ibrahim',
    'rahman',
    'hussain',
    'hussein',
    'ali',
    'hassan',
    'ahmed',
    'smith',
    'jones',
    'williams',
    'brown',
    'garcia',
    'miller',
  ].map((name) => name.toLowerCase()),
)

const PARTICLES = new Set(['al', 'el', 'bin', 'bint', 'ibn', 'van', 'de', 'da'])

const DENY = new Set(
  [
    'procurement',
    'invoice',
    'contract',
    'agreement',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
    'dubai',
    'abu',
    'dhabi',
    'sharjah',
    'ajman',
    'usd',
    'aed',
    'eur',
    'gbp',
    'sar',
    'qar',
    'sku',
    '5g',
    '4g',
    'po',
    'rfq',
    'rfp',
    'trn',
    'vat',
    'iban',
    'swift',
    'llc',
    'fze',
    'pjsc',
    'psc',
    'ltd',
    'inc',
    'plc',
    'team',
    'the',
    'and',
    'or',
    'for',
    'from',
    'on',
    'at',
    'via',
    'by',
    'in',
    'to',
    'with',
    'quote',
    'contact',
    'vendor',
    'supplier',
    'buyer',
    'dear',
    'hello',
    'hi',
    'attention',
    'signed',
    'proposal',
    'invoice',
    'delivery',
    'payment',
    'total',
    'unit',
    'price',
    'qty',
    'quantity',
    'sheet',
    'radio',
    'please',
    'regards',
    'thanks',
    'thank',
    'sincerely',
    'manager',
    'commercial',
    'today',
    'tomorrow',
    'yesterday',
  ].map((word) => word.toLowerCase()),
)

const COMPANY_BY_LENGTH = [...COMPANIES].sort((a, b) => b.length - a.length)
const PERSON_SET = new Set(PEOPLE.map((name) => name.toLowerCase()))

const CONTEXT =
  /\b(?:quote\s+from|proposal\s+(?:by|from)|offered\s+by|provided\s+by|vendor|supplier|bidder|contact|signed\s+by|attention|attn\.?|dear|hi|hello|from)\s+([A-Za-z][A-Za-z&.'’-]{1,40}(?:\s+(?:Al|El|Bin|Bint|Ibn|[A-Z][A-Za-z&.'’-]{1,40})){0,3})/gi

export function detectFreeTextNames(text: string): NameHit[] {
  const hits: NameHit[] = []
  scanCompanies(text, hits)
  scanContext(text, hits)
  scanPeople(text, hits)
  scanNer(text, hits)
  return hits
}

export function isDeniedWord(word: string): boolean {
  return DENY.has(word.toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
}

function scanCompanies(text: string, hits: NameHit[]) {
  for (const company of COMPANY_BY_LENGTH) {
    if (company === 'e&' || company === 'du' || company.length <= 3) {
      addShortBrand(text, company, hits)
      continue
    }
    const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(company)}(?![A-Za-z0-9])`, 'gi')
    for (const match of text.matchAll(re)) {
      if (match.index == null) continue
      pushHit(hits, match.index, match.index + match[0].length, 'SUPPLIER', match[0], 74)
    }
  }
}

function addShortBrand(text: string, company: string, hits: NameHit[]) {
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(company)}(?![A-Za-z0-9])`, 'gi')
  for (const match of text.matchAll(re)) {
    if (match.index == null) continue
    const raw = match[0]
    const before = text.slice(Math.max(0, match.index - 32), match.index)
    const inContext = /(?:quote\s+from|proposal\s+(?:by|from)|vendor|supplier|bidder|from|with|via)\s+$/i.test(before)
    const shouted = raw === raw.toUpperCase() && /[A-Z]/.test(raw)
    const brandForm = company === 'du' || company === 'e&'
    if (!inContext && !shouted && !brandForm) continue
    if (company === 'du' && !inContext && raw.toLowerCase() === 'du' && !shouted) {
      pushHit(hits, match.index, match.index + raw.length, 'SUPPLIER', raw, 74)
      continue
    }
    pushHit(hits, match.index, match.index + raw.length, 'SUPPLIER', raw, 74)
  }
}

function scanContext(text: string, hits: NameHit[]) {
  for (const match of text.matchAll(CONTEXT)) {
    if (match.index == null || !match[1]) continue
    const local = match[0].lastIndexOf(match[1])
    const start = match.index + local
    const trimmed = trimName(match[1])
    if (!trimmed) continue
    const end = start + trimmed.length
    const value = text.slice(start, end)
    if (isDeniedPhrase(value)) continue
    const type: 'SUPPLIER' | 'CONTACT' = companyKey(value) ? 'SUPPLIER' : 'CONTACT'
    if (type === 'CONTACT' && !looksLikePerson(value) && !companyKey(value)) continue
    pushHit(hits, start, end, type, value, 80)
  }
}

function scanPeople(text: string, hits: NameHit[]) {
  for (const name of PEOPLE) {
    const re = new RegExp(`(?<![A-Za-z])${escapeRegExp(name)}(?![A-Za-z])`, 'gi')
    for (const match of text.matchAll(re)) {
      if (match.index == null) continue
      const raw = match[0]
      const before = text.slice(Math.max(0, match.index - 28), match.index)
      const inContext = /(?:quote\s+from|proposal\s+(?:by|from)|vendor|supplier|contact|signed\s+by|attention|attn\.?|dear|hi|hello|from)\s+$/i.test(before)
      const capitalized = raw[0] === raw[0].toUpperCase()
      if (!capitalized && !inContext) continue
      const extended = extendPerson(text, match.index, match.index + raw.length)
      if (isDeniedPhrase(extended.value)) continue
      pushHit(hits, extended.start, extended.end, 'CONTACT', extended.value, 72)
    }
  }
}

function scanNer(text: string, hits: NameHit[]) {
  if (!text.trim()) return
  const doc = nlp(text)
  const places = new Set<string>(
    doc
      .places()
      .json()
      .map((place: { text?: string }) => cleanToken(place.text ?? '')),
  )
  const people = doc.people().json({ offset: true }) as NerJson[]
  const orgs = doc.organizations().json({ offset: true }) as NerJson[]
  const proper = doc.match('#ProperNoun').json({ offset: true }) as NerJson[]

  for (const hit of people) addNer(text, hit, 'CONTACT', places, hits, false)
  for (const hit of orgs) addNer(text, hit, 'SUPPLIER', places, hits, false)
  for (const hit of proper) addNer(text, hit, companyKey(cleanToken(hit.text ?? '')) ? 'SUPPLIER' : 'CONTACT', places, hits, true)
}

interface NerJson {
  text?: string
  offset?: { start?: number; length?: number }
}

function addNer(text: string, hit: NerJson, type: 'SUPPLIER' | 'CONTACT', places: Set<string>, hits: NameHit[], lexiconOnly: boolean) {
  const start = hit.offset?.start
  const length = hit.offset?.length
  if (start == null || length == null) return
  const cleaned = cleanSlice(text, start, start + length)
  if (!cleaned || cleaned.value.length < 2) return
  if (places.has(cleaned.value.toLowerCase()) && !companyKey(cleaned.value)) return
  if (isDeniedPhrase(cleaned.value)) return
  if (lexiconOnly) {
    const key = companyKey(cleaned.value)
    const person = looksLikePerson(cleaned.value)
    if (!key && !person) return
    pushHit(hits, cleaned.start, cleaned.end, key ? 'SUPPLIER' : 'CONTACT', cleaned.value, key ? 74 : 71)
    return
  }
  if (type === 'SUPPLIER' && places.has(cleaned.value.toLowerCase())) return
  if (type === 'SUPPLIER' && !companyKey(cleaned.value) && !hasLegalSuffix(cleaned.value)) return
  const extended = type === 'CONTACT' ? extendPerson(text, cleaned.start, cleaned.end) : { start: cleaned.start, end: cleaned.end, value: cleaned.value }
  if (isDeniedPhrase(extended.value)) return
  pushHit(hits, extended.start, extended.end, type, extended.value, type === 'SUPPLIER' ? 73 : 71)
}

function extendPerson(text: string, start: number, end: number): { start: number; end: number; value: string } {
  let cursor = end
  let parts = 0
  while (parts < 3) {
    const match = /^\s+(Al|El|Bin|Bint|Ibn|[A-Z][a-zA-Z''.-]{1,24})\b/.exec(text.slice(cursor))
    if (!match) break
    const word = match[1]
    if (isDeniedWord(word) || companyKey(word) || TRAILING_STOPS.has(word.toLowerCase())) break
    const particle = PARTICLES.has(word.toLowerCase())
    const surname = SURNAMES.has(word.toLowerCase()) || /^[A-Z][a-z''.-]{2,}$/.test(word)
    if (!particle && !surname) break
    cursor += match[0].length
    parts += 1
    if (!particle) continue
  }
  return { start, end: cursor, value: text.slice(start, cursor) }
}

function looksLikePerson(value: string): boolean {
  const words = value.split(/\s+/).filter(Boolean)
  if (!words.length || words.some((word) => isDeniedWord(word))) return false
  if (words.length === 1) return PERSON_SET.has(words[0].toLowerCase())
  return PERSON_SET.has(words[0].toLowerCase()) || words.every((word) => PARTICLES.has(word.toLowerCase()) || /^[A-Z]/.test(word))
}

function hasLegalSuffix(value: string): boolean {
  return /\b(?:L\.?L\.?C\.?|FZE|FZCO|P\.?J\.?S\.?C\.?|P\.?S\.?C\.?|Ltd\.?|Limited|Inc\.?|PLC|GmbH|Corporation|Corp\.?)\b/i.test(value)
}

function companyKey(value: string): boolean {
  const key = value.trim().toLowerCase()
  return COMPANIES.some((company) => company.toLowerCase() === key)
}

function isDeniedPhrase(value: string): boolean {
  const words = value.split(/\s+/).filter(Boolean)
  return words.length > 0 && words.every((word) => isDeniedWord(word))
}

function cleanToken(value: string): string {
  return value.replace(/^[\s—–.,;:!?]+|[\s—–.,;:!?]+$/g, '')
}

function cleanSlice(text: string, start: number, end: number): { start: number; end: number; value: string } | null {
  let s = start
  let e = Math.min(end, text.length)
  while (s < e && /[\s—–-]/.test(text[s] ?? '')) s += 1
  while (e > s && /[\s—–.,;:!?'")\]]/.test(text[e - 1] ?? '')) e -= 1
  if (e <= s) return null
  return { start: s, end: e, value: text.slice(s, e) }
}

function trimName(value: string): string {
  const words = value.split(/\s+/)
  while (words.length && isDeniedWord(words[words.length - 1] ?? '')) words.pop()
  while (words.length && isDeniedWord(words[0] ?? '')) words.shift()
  return words.join(' ')
}

const TRAILING_STOPS = new Set(['on', 'at', 'via', 'by', 'for', 'in', 'to', 'with', 'from', 'and', 'or'])

function withoutTrailingStops(value: string): string {
  let out = value.trimEnd()
  while (true) {
    const match = out.match(/^(.*\S)\s+([A-Za-z]+)$/)
    if (!match || !TRAILING_STOPS.has(match[2].toLowerCase())) break
    out = match[1]
  }
  return out
}

function pushHit(hits: NameHit[], start: number, end: number, type: 'SUPPLIER' | 'CONTACT', value: string, priority: number) {
  const cleaned = withoutTrailingStops(value)
  if (!cleaned || cleaned.length < 2 || isDeniedPhrase(cleaned)) return
  const end2 = start + cleaned.length
  hits.push({ start, end: end2, type, value: cleaned, priority })
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function nameTypeLabel(type: EntityType | NameHit['type']): string {
  return type === 'SUPPLIER' ? 'company' : 'person'
}
