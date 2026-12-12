import { describe, expect, it } from 'vitest'
import { anonymize, createVault, DEFAULT_POLICY, demoAnswer, getSample, normalizePolicy, rehydrate, verifyZeroLeak } from '../src/engine'
import type { Policy } from '../src/engine'

const scalePolicy: Policy = normalizePolicy({ ...DEFAULT_POLICY, pricingMode: 'scale' })
const redactPolicy: Policy = normalizePolicy({ ...DEFAULT_POLICY, pricingMode: 'redact' })

function shield(text: string, policy: Policy = scalePolicy, factor = 0.7341) {
  const vault = createVault(factor)
  const result = anonymize(text, vault, policy)
  return { vault, ...result, restored: rehydrate(result.sanitized, vault) }
}

describe('procurement anonymizer', () => {
  it('tokenizes a UAE Emirates ID and keeps it stable', () => {
    const text = 'Signatory Emirates ID: 784-1992-8834105-7 and again 784-1992-8834105-7.'
    const { sanitized, restored } = shield(text, redactPolicy)
    expect(sanitized).not.toContain('784-1992-8834105-7')
    expect(sanitized.match(/\[NATIONAL_ID_1\]/g)).toHaveLength(2)
    expect(restored).toBe(text)
  })

  it('maps +971 and local 05 mobiles for the same person to one phone token', () => {
    const text = 'Call +971 50 377 9120 or 050 377 9120 today.'
    const { sanitized, vault } = shield(text, redactPolicy)
    expect(sanitized).not.toMatch(/\+971|050/)
    expect(sanitized.match(/\[PHONE_1\]/g)).toHaveLength(2)
    expect(vault.tokenToValue.get('[PHONE_1]')).toContain('971')
    expect(rehydrate(sanitized, vault)).toContain('+971 50 377 9120')
  })

  it('tokenizes UAE IBAN, labeled TRN, and passport', () => {
    const text = [
      'Supplier IBAN: AE070331234567890123456',
      'Supplier TRN: 100998877665544',
      'Signatory passport: N2083347',
    ].join('\n')
    const { sanitized, restored } = shield(text, redactPolicy)
    expect(sanitized).not.toContain('AE070331234567890123456')
    expect(sanitized).not.toContain('100998877665544')
    expect(sanitized).not.toContain('N2083347')
    expect(sanitized).toContain('[IBAN_1]')
    expect(sanitized).toContain('[TAX_ID_1]')
    expect(sanitized).toContain('[PASSPORT_1]')
    expect(restored).toBe(text)
  })

  it('distinguishes buyer and supplier and reuses supplier tokens', () => {
    const text = 'Buyer: Emirates Digital Infrastructure PJSC\nSupplier: Al Noor Networks LLC\nAward to Al Noor Networks LLC.'
    const { sanitized, restored } = shield(text, redactPolicy)
    expect(sanitized).toContain('[BUYER_1]')
    expect(sanitized).toContain('[SUPPLIER_1]')
    expect(sanitized).not.toContain('Al Noor')
    expect(sanitized).not.toContain('Emirates Digital')
    expect(sanitized.match(/\[SUPPLIER_1\]/g)?.length).toBeGreaterThanOrEqual(2)
    expect(restored).toBe(text)
  })

  it('redacts prices to stable tokens and round-trips the sentence', () => {
    const text = 'Unit price AED 48,500.00. Total amount AED 5,820,000.00. Qty 120 stays.'
    const { sanitized, restored } = shield(text, redactPolicy)
    expect(sanitized).not.toMatch(/48,500|5,820,000/)
    expect(sanitized).toContain('[PRICE_1]')
    expect(sanitized).toContain('[AMOUNT_1]')
    expect(sanitized).toContain('120')
    expect(restored).toBe(text)
  })

  it('scales prices by a secret factor, preserves ratios, and restores exact originals', () => {
    const text = 'Alpha LLC quoted AED 48,500.00. Beta LLC quoted AED 46,200.00. Qty 120.'
    const { sanitized, restored, vault } = shield(text, scalePolicy, 0.7341)
    expect(sanitized).not.toContain('48,500')
    expect(sanitized).not.toContain('46,200')
    expect(sanitized).not.toContain('Alpha')
    expect(sanitized).toContain('120')
    expect(sanitized).not.toContain(String(vault.factor))
    const amounts = [...sanitized.matchAll(/AED\s([\d,]+\.\d{2})/g)].map((match) => Number(match[1].replace(/,/g, '')))
    expect(amounts).toHaveLength(2)
    expect(amounts[0] / amounts[1]).toBeCloseTo(48500 / 46200, 3)
    expect(amounts[0]).toBeCloseTo(48500 * 0.7341, 2)
    expect(restored).toBe(text)
  })

  it('unscales a computed currency gap and leaves the percentage untouched', () => {
    const text = 'Alpha LLC quoted AED 200.00. Beta LLC quoted AED 80.00.'
    const vault = createVault(0.5)
    const { sanitized } = anonymize(text, vault, scalePolicy)
    expect(sanitized).toContain('AED 100.00')
    expect(sanitized).toContain('AED 40.00')
    const raw = '[SUPPLIER_1] is cheaper by AED 60.00, a 60.0% gap versus [SUPPLIER_2].'
    const out = rehydrate(raw, vault)
    expect(out).toContain('Alpha LLC')
    expect(out).toContain('Beta LLC')
    expect(out).toContain('AED 120.00')
    expect(out).toContain('60.0%')
  })

  it('always anonymizes a custom project codename', () => {
    const policy = normalizePolicy({
      pricingMode: 'redact',
      categories: { ...DEFAULT_POLICY.categories, procurementRefs: false },
      customTerms: [{ phrase: 'Operation Sandglass', type: 'PROJECT' }],
    })
    const text = 'Internal name Operation Sandglass is restricted. Email ada@example.com stays if channels are on.'
    const offChannels = normalizePolicy({
      ...policy,
      categories: { ...policy.categories, contactChannels: false },
    })
    const { sanitized, restored } = shield(text, offChannels)
    expect(sanitized).toContain('[PROJECT_1]')
    expect(sanitized).not.toContain('Sandglass')
    expect(sanitized).toContain('ada@example.com')
    expect(restored).toBe(text)
  })

  it('anonymizes the telecom bid sheet without leaking suppliers, IDs, or real prices', () => {
    const sample = getSample('bid-sheet')!
    const { sanitized, entities, restored, vault } = shield(sample.text, scalePolicy, 0.7341)
    for (const secret of [
      'Helios',
      'Rheinwerk',
      'Meridian Cloud',
      'Hartwell',
      'Priya',
      'Omar',
      'Sarah',
      'Northwind',
      'Atlas Backbone',
      '@',
      '+1',
      '+49',
      '+44',
      '+65',
      '219-09-9999',
      'DE123456789',
      'GB123456789',
      '48,500',
      '46,200',
      '51,950',
      'N2083347',
      'SKU-RR-5G-440',
    ]) {
      expect(sanitized, secret).not.toContain(secret)
    }
    expect(sanitized).toContain('120')
    expect(sanitized).toContain('5G Radio Unit RR440')
    expect(sanitized).toContain('[SUPPLIER_1]')
    expect(sanitized).toContain('[SUPPLIER_3]')
    expect(sanitized).toContain('[BUYER_1]')
    expect(entities.find((entity) => entity.type === 'NATIONAL_ID')).toBeTruthy()
    expect(entities.find((entity) => entity.type === 'TAX_ID')).toBeTruthy()
    const report = verifyZeroLeak(sanitized, vault, scalePolicy)
    expect(report.findings).toEqual([])
    expect(report.ok).toBe(true)
    expect(restored).toBe(sample.text.replace(/\r\n/g, '\n'))
  })

  it('round-trips the MSA and the vendor email in both pricing modes', () => {
    for (const id of ['msa', 'quote-email'] as const) {
      const sample = getSample(id)!
      for (const policy of [scalePolicy, redactPolicy]) {
        const { sanitized, restored, vault } = shield(sample.text, policy, 0.7341)
        expect(restored, `${id} ${policy.pricingMode}`).toBe(sample.text.replace(/\r\n/g, '\n'))
        expect(verifyZeroLeak(sanitized, vault, policy).ok, `${id} ${policy.pricingMode}`).toBe(true)
        expect(sanitized).not.toMatch(/\b784-\d{4}-\d{7}-\d\b/)
        expect(sanitized).not.toMatch(/\b(?:AE|DE|GB)\d{2}[A-Z0-9]{10,30}\b/)
      }
    }
  })

  it('does not absorb a trailing preposition into a person token', () => {
    const text = 'Quote from Etisalat — contact Ahmed on +1 415 555 0199'
    const { sanitized, restored, entities } = shield(text, redactPolicy)
    const contact = entities.find((entity) => entity.type === 'CONTACT')
    expect(contact?.value).toBe('Ahmed')
    expect(sanitized).toContain('[CONTACT_1] on')
    expect(sanitized).toContain('[PHONE_1]')
    expect(sanitized).not.toContain('+1')
    expect(restored).toBe(text)
  })

  it('tokenizes global currencies, tax IDs, IBANs, and phones', () => {
    const text = [
      'EIN 12-3456789 and VAT DE123456789 and GSTIN 22AAAAA0000A1Z5.',
      'SSN 219-09-9999. NIN AB123456C. Emirates ID 784-1992-8834105-7.',
      'IBAN DE89370400440532013000 and GB29NWBK60161331926819. SWIFT DEUTDEFF.',
      'Call +44 20 7946 0958 or +91 98765 43210 or 415-555-0199.',
      'Quotes: $48,500, €120,000.00, £95,000, USD 1,250,000, INR 12,500,000, JPY 980,000.',
    ].join(' ')
    const { sanitized, restored } = shield(text, redactPolicy)
    for (const secret of ['12-3456789', 'DE123456789', '22AAAAA0000A1Z5', '219-09-9999', 'AB123456C', '784-1992-8834105-7', 'DE89370400440532013000', 'GB29NWBK60161331926819', 'DEUTDEFF', '+44', '+91', '415-555-0199', '$48,500', '€120,000.00', '£95,000', '1,250,000', '12,500,000', '980,000']) {
      expect(sanitized, secret).not.toContain(secret)
    }
    expect(sanitized).toContain('[TAX_ID_')
    expect(sanitized).toContain('[NATIONAL_ID_')
    expect(sanitized).toContain('[IBAN_')
    expect(sanitized).toContain('[SWIFT_')
    expect(sanitized).toContain('[PHONE_')
    expect(sanitized).toMatch(/\[PRICE_|\[AMOUNT_/)
    expect(restored).toBe(text)
  })

  it('tokenizes free-text company and person names and refuses a dishonest zero-leak', () => {
    const text = 'Quote from Etisalat — contact Ahmed on +971 50 123 4567 for AED 1,250,000'
    const { sanitized, restored, vault } = shield(text, redactPolicy)
    expect(sanitized).not.toMatch(/Etisalat|Ahmed|\+971|1,250,000/)
    expect(sanitized).toContain('[SUPPLIER_1]')
    expect(sanitized).toContain('[CONTACT_1]')
    expect(sanitized).toContain('[PHONE_1]')
    expect(sanitized).toMatch(/\[PRICE_1\]|\[AMOUNT_1\]/)
    expect(verifyZeroLeak(sanitized, vault, redactPolicy).ok).toBe(true)
    expect(restored).toBe(text)
    const empty = createVault(0.7341)
    const honest = verifyZeroLeak(text, empty, redactPolicy)
    expect(honest.ok).toBe(false)
    expect(honest.findings.join(' ')).toMatch(/Etisalat/)
    expect(honest.findings.join(' ')).toMatch(/Ahmed/)
  })

  it('keeps ordinary procurement vocabulary in free text', () => {
    const text = 'Procurement sent the Invoice on Monday in January. Delivery in Dubai. The 5G SKU is priced in AED and USD. Please review the Contract.'
    const { sanitized, restored } = shield(text, redactPolicy)
    for (const word of ['Procurement', 'Invoice', 'Monday', 'January', 'Dubai', '5G', 'SKU', 'AED', 'USD', 'Contract']) {
      expect(sanitized, word).toContain(word)
    }
    expect(restored).toBe(text)
  })

  it('anonymizes names across a multi-paragraph sourcing email', () => {
    const text = [
      'Hello team,',
      '',
      'Quote from Huawei for the metro radio refresh. Please contact Fatima if the commercial schedule slips.',
      '',
      'A second proposal by Ericsson arrived this morning. Omar will walk the buyer through it on Thursday.',
      'Regards,',
      'Gaurav',
    ].join('\n')
    const { sanitized, restored, vault } = shield(text, scalePolicy, 0.7341)
    for (const secret of ['Huawei', 'Fatima', 'Ericsson', 'Omar', 'Gaurav']) {
      expect(sanitized, secret).not.toContain(secret)
    }
    expect(sanitized).toContain('Hello team')
    expect(sanitized).toContain('Thursday')
    expect(sanitized).toContain('[SUPPLIER_')
    expect(sanitized).toContain('[CONTACT_')
    expect(verifyZeroLeak(sanitized, vault, scalePolicy).ok).toBe(true)
    expect(restored).toBe(text)
  })

  it('demo ranking uses only shielded text and rehydrates to the real leader', () => {
    const sample = getSample('bid-sheet')!
    const { sanitized, vault } = shield(sample.text, scalePolicy, 0.7341)
    const raw = demoAnswer({
      document: sanitized,
      question: sample.question,
      pricingMode: 'scale',
    })
    expect(raw).not.toMatch(/Rheinwerk|Helios|Hartwell|Priya|46,200|48,500/)
    expect(raw).toContain('[SUPPLIER_')
    expect(raw).toMatch(/4\.7%/)
    const shown = rehydrate(raw, vault)
    expect(shown).toContain('Rheinwerk Systems GmbH')
    expect(shown).toContain('46,200.00')
    expect(shown).toContain('4.7%')
    expect(shown).not.toContain('[SUPPLIER_')
  })
})
