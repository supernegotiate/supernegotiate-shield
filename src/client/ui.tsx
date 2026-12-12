import type { ReactNode } from 'react'
import type { ProviderId } from '../shared/types'

export function PageHead({ eyebrow, title, copy }: { eyebrow: string; title: string; copy: string }) {
  return (
    <header className="page-head">
      <div className="kicker">{eyebrow}</div>
      <h1>{title}</h1>
      <p>{copy}</p>
    </header>
  )
}

export function ShieldMark({ small = false }: { small?: boolean }) {
  const size = small ? 16 : 28
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <path d="M16 2.2 27.5 7v8.4c0 6.6-4.6 11.6-11.5 13.8C9.1 27 4.5 22 4.5 15.4V7L16 2.2z" fill="#0f6e56" />
      <path d="M16 6.2 23.2 9.2v5.6c0 4.3-2.9 7.6-7.2 9.1-4.3-1.5-7.2-4.8-7.2-9.1V9.2L16 6.2z" fill="#e7f4ef" />
      <path d="M11.2 15.6 14.3 18.7 20.8 12.2" fill="none" stroke="#0f6e56" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ModelMark({ id }: { id: ProviderId }) {
  if (id === 'anthropic') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M12 3.2 13.4 9.2 19.5 8.2 14.8 12 19.5 15.8 13.4 14.8 12 20.8 10.6 14.8 4.5 15.8 9.2 12 4.5 8.2 10.6 9.2 12 3.2z" fill="currentColor" />
      </svg>
    )
  }
  if (id === 'gemini') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M12 2.8 14.2 9.8 21.2 12 14.2 14.2 12 21.2 9.8 14.2 2.8 12 9.8 9.8 12 2.8z" fill="currentColor" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <circle cx="8" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="15" cy="9" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="15" cy="15" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

export function label(type: string) {
  const names: Record<string, string> = {
    SUPPLIER: 'Supplier',
    BUYER: 'Buyer',
    CONTACT: 'Contact',
    EMAIL: 'Email',
    PHONE: 'Phone',
    EMIRATES_ID: 'Emirates ID',
    PASSPORT: 'Passport',
    IBAN: 'IBAN',
    BANK_ACCOUNT: 'Account',
    TRN: 'TRN',
    SWIFT: 'SWIFT',
    PO: 'PO',
    CONTRACT: 'Contract',
    RFP: 'RFQ',
    ADDRESS: 'Address',
    SKU: 'SKU',
    PROJECT: 'Project',
    PRICE: 'Price',
    AMOUNT: 'Amount',
  }
  return names[type] ?? type
}

export function Pane({ title, note, tone, children }: { title: string; note: string; tone: 'paper' | 'wire'; children: ReactNode }) {
  return (
    <section className={`pane ${tone}`}>
      <header>
        <strong>{title}</strong>
        <span>{note}</span>
      </header>
      <div className="pane-body">{children}</div>
    </section>
  )
}
