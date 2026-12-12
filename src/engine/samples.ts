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
    title: 'Global Hardware & Cloud Bid Comparison',
    eyebrow: 'CSV / table',
    filename: 'Global-Hardware-Cloud-Bids.csv',
    question:
      'Which supplier is lowest on the like-for-like SKU, what is the percentage gap to the next bid, and which quote is an outlier?',
    text: `Buyer: Northwind Industrial Holdings Inc
Buyer EIN: 12-3456789
RFQ: RFQ-NYC-2026-1842
Project: Atlas Backbone
Delivery site: 400 West 14th Street, New York, NY 10014, USA
Payment terms: Net 30

Supplier,Contact,Email,Phone,Passport,National ID,SKU,Description,Qty,Unit Price (USD),Total (USD),Tax ID,IBAN
Helios Compute Inc,Priya Shah,priya.shah@helios-compute.example,+1 (415) 555-0199,N2083347,219-09-9999,SKU-RR-5G-440,5G Radio Unit RR440,120,"$48,500.00","$5,820,000.00",12-3456780,US00NOTANIBAN000000000
Rheinwerk Systems GmbH,Omar Weiss,omar.weiss@rheinwerk.example,+49 30 12345678,P4412981,T22000129,SKU-RR-5G-440,5G Radio Unit RR440,120,"$46,200.00","$5,544,000.00",DE123456789,DE89370400440532013000
Meridian Cloud Pte Ltd,Wei Lin Tan,wei.tan@meridian-cloud.example,+65 6123 4567,K1902846,S1234567D,SKU-RR-5G-440,5G Radio Unit RR440,120,"$50,400.00","$6,048,000.00",201912345K,SG00NOTANIBAN00000000
Hartwell Networks Ltd,Sarah Bennett,sarah.bennett@hartwell.example,+44 20 7946 0958,A6621844,AB123456C,SKU-RR-5G-440,5G Radio Unit RR440,120,"$51,950.00","$6,234,000.00",GB123456789,GB29NWBK60161331926819
`,
  },
  {
    id: 'msa',
    title: 'Master Services Agreement',
    eyebrow: 'Contract excerpt',
    filename: 'Atlas-MSA-excerpt.txt',
    question:
      'Summarize the parties, annual value, term, and commercial risks in this excerpt. List the identifiers that must stay inside the workspace.',
    text: `MASTER SERVICES AGREEMENT
Contract No: MSA-LON-2026-0144
PO Reference: PO-88421
RFQ: RFQ-FRA-2026-077

This Master Services Agreement is entered into on 12 March 2026.

Buyer: Northwind Industrial Holdings Inc
Registered office: 400 West 14th Street, New York, NY 10014, USA
Buyer EIN: 13-4567890

Supplier: Rheinwerk Systems GmbH
Registered office: Leopoldstrasse 18, 80802 Munich, Germany
Supplier VAT: DE139274856
Supplier IBAN: DE44500105175407324931

Signatory: Hassan Ibrahim
Signatory passport: P7734102
Signatory national ID: T220001293
Signatory mobile: +49 151 23456789
Signatory email: hassan.ibrahim@rheinwerk.example

Contract value: EUR 4,800,000.00 per annum, for a term of 36 months.
Mobilization fee: USD 420,000.00 payable against PO-88421.
SWIFT: DEUTDEFF

Scope: managed infrastructure for 42 sites across North America and Europe.
Liability cap: 100% of annual contract value.
Payment terms: 45 days.
The signatory Hassan Ibrahim warrants that Rheinwerk Systems GmbH is the contracting supplier and that Northwind Industrial Holdings Inc is the buyer.
`,
  },
  {
    id: 'quote-email',
    title: 'Supplier Commercial Quote Email',
    eyebrow: 'Email',
    filename: 'Hartwell-commercial-quote.txt',
    question: 'What is the net quote after discount, and which tax and bank details must stay inside the workspace?',
    text: `From: Sarah Bennett <sarah.bennett@hartwell.example>
To: Procurement Desk <procurement@northwind.example>
Subject: Commercial quote for structured cabling, London and Chicago
Date: 2 April 2026

Dear Procurement team,

Vendor: Hartwell Networks Ltd
Vendor VAT: GB283746159
Contact: Sarah Bennett
Contact phone: +44 7700 900123

Firm quote for RFQ-LON-2026-2201, project Metro Depot Cabling.

Lot A, Cat6A horizontal cabling, 1800 drops: GBP 240.00 per drop, total GBP 432,000.00
Lot B, fibre backbone, 24 cores: USD 186,400.00
Trade discount 7.5% if the PO is issued before 30 April 2026.
Net quote after discount: GBP 399,600.00 plus USD 186,400.00

Bank details for onboarding:
Account name: Hartwell Networks Ltd
Sort code: 20-00-00
Account: 12345678
IBAN: GB82WEST12345698765432
SWIFT: NWBKGB2L

Validity: 21 days. Incoterms: DDP Chicago.
Passport of authorized signatory: N6621844

Regards,
Sarah Bennett
Commercial Manager
`,
  },
]

export function getSample(id: string): SampleScenario | undefined {
  return SAMPLES.find((sample) => sample.id === id)
}
