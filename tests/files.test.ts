import { PDFDocument, StandardFonts } from 'pdf-lib'
import JSZip from 'jszip'
import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { anonymize, createVault, DEFAULT_POLICY, normalizePolicy } from '../src/engine'
import { extractDocument } from '../src/server/files'

const policy = normalizePolicy({ ...DEFAULT_POLICY, pricingMode: 'redact' })

async function shieldFile(name: string, buffer: Buffer) {
  const text = await extractDocument(name, buffer)
  const vault = createVault(0.7341)
  const result = anonymize(text, vault, policy)
  return { text, ...result }
}

describe('procurement file parsing', () => {
  it('reads csv text', async () => {
    const csv = 'Supplier,Phone,Qty\nGulfspan Technologies FZE,+971 55 412 8830,12\n'
    const { sanitized } = await shieldFile('bids.csv', Buffer.from(csv))
    expect(sanitized).toContain('[SUPPLIER_1]')
    expect(sanitized).toContain('[PHONE_1]')
    expect(sanitized).toContain('12')
    expect(sanitized).not.toContain('Gulfspan')
  })

  it('reads xlsx and xls workbooks', async () => {
    const rows = [
      ['Supplier', 'Phone', 'Unit Price (AED)', 'Qty'],
      ['Al Noor Networks LLC', '+971 50 377 9120', '48500', '12'],
    ]
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Bids')
    for (const bookType of ['xlsx', 'xls'] as const) {
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType }) as Buffer
      const { sanitized, text } = await shieldFile(`bids.${bookType}`, buffer)
      expect(text).toContain('Al Noor Networks LLC')
      expect(sanitized).toContain('[SUPPLIER_1]')
      expect(sanitized).not.toContain('Al Noor')
      expect(sanitized).not.toContain('+971')
      expect(sanitized).toContain('12')
      expect(sanitized).toContain('[PRICE_1]')
    }
  })

  it('reads a docx contract excerpt', async () => {
    const zip = new JSZip()
    zip.file(
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
    )
    zip.file(
      '_rels/.rels',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
    )
    zip.file(
      'word/document.xml',
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body><w:p><w:r><w:t>Supplier: Gulfspan Technologies FZE. Phone +971 55 412 8830.</w:t></w:r></w:p></w:body>
</w:document>`,
    )
    const buffer = Buffer.from(await zip.generateAsync({ type: 'nodebuffer' }))
    const { sanitized, text } = await shieldFile('msa.docx', buffer)
    expect(text).toContain('Gulfspan Technologies FZE')
    expect(sanitized).toContain('[SUPPLIER_1]')
    expect(sanitized).toContain('[PHONE_1]')
    expect(sanitized).not.toContain('Gulfspan')
  })

  it('reads a pdf quote', async () => {
    const pdf = await PDFDocument.create()
    const page = pdf.addPage([640, 400])
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    page.drawText('Supplier: Gulfspan Technologies FZE', { x: 48, y: 340, size: 14, font })
    page.drawText('IBAN AE070331234567890123456', { x: 48, y: 310, size: 14, font })
    const buffer = Buffer.from(await pdf.save())
    const { sanitized, text } = await shieldFile('quote.pdf', buffer)
    expect(text).toContain('Gulfspan Technologies FZE')
    expect(sanitized).toContain('[SUPPLIER_1]')
    expect(sanitized).toContain('[IBAN_1]')
    expect(sanitized).not.toContain('AE070331234567890123456')
  })

  it('rejects an unsupported extension', async () => {
    await expect(extractDocument('notes.exe', Buffer.from('hello'))).rejects.toThrow(/PDF, Excel/)
  })
})
