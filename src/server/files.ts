import mammoth from 'mammoth'
import { extractText, getDocumentProxy } from 'unpdf'
import * as XLSX from 'xlsx'

const ALLOWED = new Set(['pdf', 'xlsx', 'xls', 'csv', 'docx', 'txt'])

export class FileParseError extends Error {
  statusCode = 400
}

export function extensionOf(filename: string): string {
  const clean = filename.split(/[/\\]/).pop() ?? filename
  return clean.includes('.') ? (clean.split('.').pop()?.toLowerCase() ?? '') : ''
}

export async function extractDocument(filename: string, buffer: Buffer): Promise<string> {
  const ext = extensionOf(filename)
  if (!ALLOWED.has(ext)) {
    throw new FileParseError('Use a PDF, Excel (.xlsx, .xls), CSV, Word (.docx), or text file.')
  }
  if (buffer.length === 0) throw new FileParseError('The file is empty.')
  if (buffer.length > 8 * 1024 * 1024) throw new FileParseError('Files must be 8 MB or smaller.')

  let text = ''
  if (ext === 'txt' || ext === 'csv') text = buffer.toString('utf8')
  else if (ext === 'xlsx' || ext === 'xls') text = spreadsheetToText(buffer, ext)
  else if (ext === 'docx') text = await docxToText(buffer)
  else text = await pdfToText(buffer)

  text = text.replace(/\u0000/g, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
  if (!text) throw new FileParseError('No text could be read. Scanned PDFs need a text layer, or paste the text instead.')
  if (text.length > 400_000) throw new FileParseError('This file is too long to shield in one pass.')
  return text
}

function spreadsheetToText(buffer: Buffer, ext: string): string {
  try {
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false })
    if (!workbook.SheetNames.length) throw new Error('no sheets')
    return workbook.SheetNames.map((name) => {
      const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[name], { blankrows: false })
      return workbook.SheetNames.length > 1 ? `Sheet: ${name}\n${csv}` : csv
    }).join('\n\n')
  } catch {
    throw new FileParseError(`Could not read this ${ext.toUpperCase()} workbook.`)
  }
}

async function docxToText(buffer: Buffer): Promise<string> {
  try {
    const result = await mammoth.extractRawText({ buffer })
    return result.value ?? ''
  } catch {
    throw new FileParseError('Could not read this Word document. Save it as .docx and try again.')
  }
}

async function pdfToText(buffer: Buffer): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer))
    const extracted = await extractText(pdf, { mergePages: true })
    const text = extracted.text
    return Array.isArray(text) ? text.join('\n') : text
  } catch {
    throw new FileParseError('Could not read this PDF.')
  }
}
