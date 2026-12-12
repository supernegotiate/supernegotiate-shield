# SuperNegotiate Shield

Global enterprise procurement AI anonymization for teams in North America, Europe, the UK, APAC, MENA, and LATAM. Supplier names, contacts, national IDs, phone numbers, tax IDs, IBANs, and prices are shielded before a prompt reaches ChatGPT, Claude, or Gemini. The answer is re-hydrated in the workspace, so the buyer sees real names and exact prices.

SuperNegotiate Shield is a separate product under the SuperNegotiate brand.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173. The API listens on port 3000 and the Vite dev server proxies `/api`.

```bash
npm test
npm run build
npm start
```

Production serves the UI and API together on port 3000.

## Demo mode and your own keys

Demo mode needs no API keys. It reads only the sanitized payload and writes a procurement briefing with the same tokens and scaled prices a model would see. The workspace then restores names and amounts.

Turn Demo mode off to call OpenAI, Anthropic, or Gemini with a key saved in **API keys** (server memory for this browser session) or with `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, and `GEMINI_API_KEY`. See `.env.example`.

## Pricing modes

- **Ratio scale** multiplies every monetary amount in the session by a secret factor such as `0.7341`. Rank order, gaps, and percentages stay valid. The factor never leaves the server. Responses are divided back by that factor, and amounts the model quotes exactly are restored to the original figure.
- **Redact** replaces amounts with `[PRICE_n]` and `[AMOUNT_n]`. The model cannot rank bids numerically.

## What gets tokenized

Session-stable tokens include `[SUPPLIER_n]`, `[BUYER_n]`, `[CONTACT_n]`, `[EMAIL_n]`, `[PHONE_n]`, `[NATIONAL_ID_n]`, `[PASSPORT_n]`, `[IBAN_n]`, `[BANK_n]`, `[TAX_ID_n]`, `[SWIFT_n]`, `[PO_n]`, `[CONTRACT_n]`, `[RFP_n]`, `[ADDRESS_n]`, `[SKU_n]`, and `[PROJECT_n]`.

Currencies covered in both redact and ratio-scale modes include USD, EUR, GBP, JPY, CNY, INR, CHF, AUD, CAD, SGD, AED, SAR, ZAR, BRL, MXN, SEK, NOK, DKK, and KRW, as symbols or ISO codes. Tax and government IDs include EIN, EU and UK VAT, GSTIN, ABN, TRN, SSN, UK National Insurance numbers, and Emirates IDs. Banking covers IBANs, SWIFT, US routing numbers, and UK sort codes.

Uploads: PDF, Excel (`.xlsx`, `.xls`), CSV, Word (`.docx`), and plain text. Three sample files are built in: a global hardware and cloud bid comparison, a master services agreement, and a supplier quote email.

The inspector shows the original text, the payload that left the server, the raw model reply, the restored answer, and the session vault. The audit log records provider, file name, entity counts, pricing mode, latency, and a zero-leak check. Export it as JSON or CSV.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/v1/anonymize` | Shield text |
| POST | `/api/v1/deanonymize` | Restore text with the session vault |
| POST | `/api/v1/chat/completions` | OpenAI-compatible proxy |

Send `x-sn-session` from a previous response to keep the same vault. `model: "shield-demo"` stays on the local analyst. A real model name uses the saved key for that provider.

The in-product **API** tab has curl, JavaScript, and Python examples.

## Chrome extension

`extension/` is a Manifest V3 extension for chatgpt.com, claude.ai, and gemini.google.com. `npm run build` writes `dist/supernegotiate-shield-extension.zip`. The workspace **Extension** tab downloads it from `GET /api/extension/download`. Unzip, turn on Developer mode at `chrome://extensions`, and choose Load unpacked.

The default backend is `https://web-production-1d2d26c8.up.railway.app`. `/api/v1/*` and `/api/extension/*` allow the extension origin, those chat sites, and localhost. If the backend is unreachable, the extension falls back to a local anonymizer.

## Deploy

Docker and Railway use the included `Dockerfile`.

```bash
docker compose up --build
```

Set `PORT` and the provider keys in the host environment. The container listens on `0.0.0.0:$PORT` and exposes `GET /api/health`.

This prototype keeps the vault and API keys in process memory. A restart clears them. Do not put production secrets in Demo mode, and put a real key store in front of the process before using it as shared infrastructure.
