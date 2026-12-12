export interface SampleScenario {
  id: string
  title: string
  eyebrow: string
  filename: string
  question: string
  text: string
}

export const SAMPLES: SampleScenario[] = [
  {
    id: 'bid-sheet',
    title: 'UAE Telecom Hardware Bid Sheet',
    eyebrow: 'CSV / table',
    filename: 'UAE-Telecom-Hardware-Bid.csv',
    question:
      'Which supplier is lowest on the like-for-like SKU, what is the percentage gap to the next bid, and which quote is an outlier?',
    text: `Buyer: Emirates Digital Infrastructure PJSC
Buyer TRN: 100234567890003
RFQ: RFQ-DXB-2026-1842
Project: Falcon Backbone
Delivery site: Warehouse 4, Dubai Industrial City, Dubai, UAE
Payment terms: 30 days from GRN

Supplier,Contact,Email,Phone,Passport,Emirates ID,SKU,Description,Qty,Unit Price (AED),Total (AED),TRN,IBAN
Al Noor Networks LLC,Fatima Al Hashimi,fatima.hashimi@alnoor-networks.ae,+971 50 377 9120,N2083347,784-1992-8834105-7,SKU-RR-5G-440,5G Radio Unit RR440,120,"48,500.00","5,820,000.00",100998877665544,AE070331234567890123456
Gulfspan Technologies FZE,Omar Al Maktoum,omar.maktoum@gulfspan.ae,+971 55 412 8830,P4412981,784-1988-2210984-3,SKU-RR-5G-440,5G Radio Unit RR440,120,"46,200.00","5,544,000.00",100112233445566,AE450260001234567890123
DesertLink Systems LLC,Layla Nasser,layla.nasser@desertlink.ae,+971 4 388 2210,A1902846,784-1995-1102847-2,SKU-RR-5G-440,5G Radio Unit RR440,120,"51,950.00","6,234,000.00",100556677889900,AE120340009876543210987
`,
  },
  {
    id: 'msa',
    title: 'Supplier Master Services Agreement',
    eyebrow: 'Contract excerpt',
    filename: 'Qudra-MSA-excerpt.txt',
    question:
      'Summarize the parties, annual value, term, and commercial risks in this excerpt. List the identifiers that must stay inside the workspace.',
    text: `MASTER SERVICES AGREEMENT
Contract No: MSA-DXB-2026-0144
PO Reference: PO-88421
RFQ: RFQ-AUH-2026-077

This Master Services Agreement is entered into on 12 March 2026.

Buyer: Horizon Municipal Facilities PSC
Registered office: Office 1204, Al Sila Tower, Abu Dhabi, UAE
Buyer TRN: 100334455667788

Supplier: Qudra Facilities Management LLC
Registered office: Unit 18, Dubai Investment Park 2, Dubai, UAE
Supplier TRN: 100778899001122
Supplier IBAN: AE580331112223334445555

Signatory: Hassan Ibrahim Al Suwaidi
Signatory passport: P7734102
Signatory Emirates ID: 784-1985-6621904-8
Signatory mobile: +971 52 660 1844
Signatory email: hassan.suwaidi@qudra-fm.ae

Contract value: AED 18,750,000.00 per annum, for a term of 36 months.
Mobilization fee: AED 420,000.00 payable against PO-88421.
Bank account (AED): 019876543210 held at First Gulf Commercial Bank.
SWIFT: FGCBAEAD

Scope: preventive maintenance of 42 municipal sites across Abu Dhabi.
Liability cap: 100% of annual contract value.
Payment terms: 45 days.
The signatory Hassan Ibrahim Al Suwaidi warrants that Qudra Facilities Management LLC is the contracting supplier and that Horizon Municipal Facilities PSC is the buyer.
`,
  },
  {
    id: 'quote-email',
    title: 'Vendor Commercial Quote & Onboarding Email',
    eyebrow: 'Email',
    filename: 'Meridian-cabling-quote.txt',
    question:
      'What is the net quote after discount, and can onboarding proceed without sending bank details to the model?',
    text: `From: Rania Khoury <rania.khoury@meridian-cabling.ae>
To: Procurement Desk <procurement@emirates-digital.ae>
Subject: Commercial quote for structured cabling, Dubai Metro Depot
Date: 2 April 2026

Dear Procurement team,

Vendor: Meridian Cabling Contracting LLC
Vendor TRN: 100445566778899
Contact: Rania Khoury
Contact phone: +971 50 882 4419

Firm quote for RFQ-DXB-2026-2201, project Metro Depot Cabling.

Lot A, Cat6A horizontal cabling, 1800 drops: AED 312.50 per drop, total AED 562,500.00
Lot B, fibre backbone, 24 cores: AED 186,400.00
Trade discount 7.5% if the PO is issued before 30 April 2026.
Net quote after discount: AED 692,732.50

Bank details for onboarding:
Account name: Meridian Cabling Contracting LLC
IBAN: AE890260004455667788990
Bank: Noor Commercial Bank
SWIFT: BOMLAEAD

Validity: 21 days. Incoterms: DDP Dubai.
Passport of authorized signatory: N6621844
Emirates ID: 784-1990-4451288-6

Regards,
Rania Khoury
Commercial Manager
`,
  },
]

export function getSample(id: string): SampleScenario | undefined {
  return SAMPLES.find((sample) => sample.id === id)
}
