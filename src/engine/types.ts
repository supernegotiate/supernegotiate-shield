export const ENTITY_TYPES = [
  'SUPPLIER',
  'BUYER',
  'CONTACT',
  'EMAIL',
  'PHONE',
  'EMIRATES_ID',
  'PASSPORT',
  'IBAN',
  'BANK_ACCOUNT',
  'TRN',
  'SWIFT',
  'PO',
  'CONTRACT',
  'RFP',
  'ADDRESS',
  'SKU',
  'PROJECT',
  'PRICE',
  'AMOUNT',
] as const

export type EntityType = (typeof ENTITY_TYPES)[number]

export type PricingMode = 'redact' | 'scale'

export interface PolicyCategories {
  organizations: boolean
  people: boolean
  contactChannels: boolean
  governmentIds: boolean
  financialIds: boolean
  procurementRefs: boolean
  addresses: boolean
  pricing: boolean
}

export interface CustomTerm {
  phrase: string
  type: 'SUPPLIER' | 'BUYER' | 'CONTACT' | 'PROJECT' | 'SKU'
}

export interface Policy {
  pricingMode: PricingMode
  categories: PolicyCategories
  customTerms: CustomTerm[]
}

export interface EntityHit {
  type: EntityType
  /** Token such as [SUPPLIER_1], or the shielded price text in scale mode. */
  token: string
  value: string
  start: number
  end: number
}

export interface AnonymizeResult {
  sanitized: string
  entities: EntityHit[]
  counts: Record<string, number>
}

export const DEFAULT_CATEGORIES: PolicyCategories = {
  organizations: true,
  people: true,
  contactChannels: true,
  governmentIds: true,
  financialIds: true,
  procurementRefs: true,
  addresses: true,
  pricing: true,
}

export const DEFAULT_POLICY: Policy = {
  pricingMode: 'scale',
  categories: { ...DEFAULT_CATEGORIES },
  customTerms: [],
}

export const CATEGORY_OF: Record<EntityType, keyof PolicyCategories> = {
  SUPPLIER: 'organizations',
  BUYER: 'organizations',
  CONTACT: 'people',
  EMAIL: 'contactChannels',
  PHONE: 'contactChannels',
  EMIRATES_ID: 'governmentIds',
  PASSPORT: 'governmentIds',
  IBAN: 'financialIds',
  BANK_ACCOUNT: 'financialIds',
  TRN: 'financialIds',
  SWIFT: 'financialIds',
  PO: 'procurementRefs',
  CONTRACT: 'procurementRefs',
  RFP: 'procurementRefs',
  SKU: 'procurementRefs',
  PROJECT: 'procurementRefs',
  ADDRESS: 'addresses',
  PRICE: 'pricing',
  AMOUNT: 'pricing',
}

const CUSTOM_TYPES = new Set<CustomTerm['type']>(['SUPPLIER', 'BUYER', 'CONTACT', 'PROJECT', 'SKU'])

export function normalizePolicy(input?: Partial<Policy> | null): Policy {
  const mode: PricingMode = input?.pricingMode === 'redact' ? 'redact' : 'scale'
  const categories: PolicyCategories = { ...DEFAULT_CATEGORIES }
  if (input?.categories) {
    for (const key of Object.keys(categories) as (keyof PolicyCategories)[]) {
      const value = input.categories[key]
      if (typeof value === 'boolean') categories[key] = value
    }
  }
  const customTerms: CustomTerm[] = []
  for (const term of input?.customTerms ?? []) {
    if (!term || typeof term.phrase !== 'string') continue
    const phrase = term.phrase.trim().replace(/\s+/g, ' ')
    if (phrase.length < 2 || phrase.length > 80) continue
    const type = CUSTOM_TYPES.has(term.type) ? term.type : 'PROJECT'
    customTerms.push({ phrase, type })
    if (customTerms.length >= 100) break
  }
  return { pricingMode: mode, categories, customTerms }
}

export function countEntities(entities: EntityHit[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const entity of entities) counts[entity.type] = (counts[entity.type] ?? 0) + 1
  return counts
}
