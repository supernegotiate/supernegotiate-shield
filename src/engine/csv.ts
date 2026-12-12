export interface LocatedCell {
  value: string
  tokenStart: number
  tokenEnd: number
  valueStart: number
  valueEnd: number
}

export interface LocatedRow {
  cells: LocatedCell[]
  start: number
  end: number
}

export function parseCsvLocated(input: string): LocatedRow[] {
  const rows: LocatedRow[] = []
  let i = 0
  const n = input.length
  while (i < n) {
    const rowStart = i
    const cells: LocatedCell[] = []
    while (i <= n) {
      const cell = readCell(input, i)
      cells.push(cell)
      i = cell.tokenEnd
      if (i >= n) break
      const marker = input[i]
      if (marker === ',') {
        i += 1
        continue
      }
      if (marker === '\n') {
        i += 1
        break
      }
      if (marker === '\r') {
        i += 1
        if (input[i] === '\n') i += 1
        break
      }
      break
    }
    rows.push({ cells, start: rowStart, end: i })
    if (i >= n) break
  }
  while (rows.length > 1 && rows[rows.length - 1].cells.every((cell) => cell.value === '')) rows.pop()
  return rows
}

function readCell(input: string, start: number): LocatedCell {
  let i = start
  if (input[i] === '"') {
    let value = ''
    const valueStart = i + 1
    i += 1
    while (i < input.length) {
      if (input[i] === '"') {
        if (input[i + 1] === '"') {
          value += '"'
          i += 2
          continue
        }
        const valueEnd = i
        i += 1
        return { value, tokenStart: start, tokenEnd: i, valueStart, valueEnd }
      }
      value += input[i]
      i += 1
    }
    return { value, tokenStart: start, tokenEnd: i, valueStart, valueEnd: i }
  }
  const valueStart = i
  while (i < input.length && input[i] !== ',' && input[i] !== '\n' && input[i] !== '\r') i += 1
  return { value: input.slice(valueStart, i), tokenStart: start, tokenEnd: i, valueStart, valueEnd: i }
}

export function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

export function renderCell(value: string, originallyQuoted: boolean): string {
  if (originallyQuoted || /[",\n\r]/.test(value)) return csvEscape(value)
  return value
}

export type HeaderKind =
  | 'supplier'
  | 'buyer'
  | 'contact'
  | 'email'
  | 'phone'
  | 'emirates'
  | 'passport'
  | 'sku'
  | 'description'
  | 'qty'
  | 'price'
  | 'amount'
  | 'trn'
  | 'iban'
  | 'bank'
  | 'po'
  | 'contract'
  | 'rfp'
  | 'address'
  | 'project'
  | 'text'

export function classifyHeader(header: string): HeaderKind {
  const h = header.trim().toLowerCase()
  if (!h) return 'text'
  if (/emirates|\beid\b|national\s*id|\bssn\b|social security|insurance number|\bnin\b/.test(h)) return 'emirates'
  if (/passport/.test(h)) return 'passport'
  if (/e-?mail/.test(h)) return 'email'
  if (/phone|mobile|\btel\b/.test(h)) return 'phone'
  if (/iban/.test(h)) return 'iban'
  if (/swift|bic/.test(h)) return 'bank'
  if (/\btrn\b|\bvat\b|\btax\b|\bein\b|gstin|\bgst\b|\babn\b/.test(h)) return 'trn'
  if (/unit\s*price|\bprice\b|\brate\b/.test(h)) return 'price'
  if (/qty|quantity|\bunits?\b/.test(h)) return 'qty'
  if (/total|amount|extended|\bvalue\b/.test(h)) return 'amount'
  if (/supplier|vendor|bidder|tenderer/.test(h)) return 'supplier'
  if (/buyer|customer|purchaser/.test(h)) return 'buyer'
  if (/contact|signatory|\bperson\b/.test(h)) return 'contact'
  if (/sku|part\s*(?:no|number)|item\s*code/.test(h)) return 'sku'
  if (/address|site|location/.test(h)) return 'address'
  if (/project|codename/.test(h)) return 'project'
  if (/\bpo\b|purchase order/.test(h)) return 'po'
  if (/contract|\bmsa\b/.test(h)) return 'contract'
  if (/rfq|rfp|rfx/.test(h)) return 'rfp'
  if (/bank|account|routing|sort\s*code|\baba\b/.test(h)) return 'bank'
  if (/desc|item\b|scope/.test(h)) return 'description'
  return 'text'
}

export function plainTables(text: string): { headers: string[]; rows: string[][] }[] {
  const tables: { headers: string[]; rows: string[][] }[] = []
  for (const block of text.split(/\n\s*\n/)) {
    const located = parseCsvLocated(block.trim())
    if (!looksLikeTable(located)) continue
    tables.push({
      headers: located[0].cells.map((cell) => cell.value),
      rows: located
        .slice(1)
        .filter((row) => row.cells.some((cell) => cell.value.trim()))
        .map((row) => row.cells.map((cell) => cell.value)),
    })
  }
  return tables
}

export function looksLikeTable(rows: LocatedRow[]): boolean {
  if (rows.length < 2) return false
  const width = rows[0].cells.length
  if (width < 4) return false
  const consistent = rows.filter((row) => row.cells.length === width).length
  if (consistent < Math.ceil(rows.length * 0.75)) return false
  const known = rows[0].cells.map((cell) => classifyHeader(cell.value)).filter((kind) => kind !== 'text').length
  return known >= 2
}
