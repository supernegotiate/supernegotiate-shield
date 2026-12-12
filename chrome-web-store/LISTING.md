# Chrome Web Store listing — SuperNegotiate Shield

Copy these answers into the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole). The upload file is `supernegotiate-shield-cws-upload.zip`. `manifest.json` is at the root of that zip.

## Store listing

| Field | Value |
| --- | --- |
| Title | SuperNegotiate Shield — AI Anonymizer for Procurement |
| Summary | Shield procurement data before ChatGPT, Claude, and Gemini. Restore names and prices in your browser. |
| Category | Productivity |
| Language | English |
| Homepage URL | https://web-production-1d2d26c8.up.railway.app |
| Privacy policy URL | https://web-production-1d2d26c8.up.railway.app/privacy |

Summary length is 101 characters (limit 132).

## Detailed description

SuperNegotiate Shield anonymizes procurement data before it reaches ChatGPT, Claude, or Gemini, then restores the real names and prices in the reply you read.

Use it on a bid sheet, contract, or supplier email. The Shield bar on the composer can:

- Turn shielding on or off
- Redact amounts, or scale them by a secret factor so the model can still rank bids and compute savings
- Shield and send the message you were about to submit
- Shield a PDF, Excel, CSV, Word, or text file and insert the sanitized text

Tokens such as [SUPPLIER_1] and scaled prices are restored in the assistant reply from a vault kept in this browser session. Clear that vault from the extension popup at any time.

The extension talks only to the Shield backend you configure (the hosted SuperNegotiate Shield server by default, or a server you run on localhost). It does not train models on your text and it does not sell or share that text.

## Single purpose

SuperNegotiate Shield has one purpose: anonymize procurement text and files the user chooses to send to ChatGPT, Claude, or Gemini, then restore the original values in that chat page from a local session vault.

## Permission justifications

Paste each justification next to the matching permission in the dashboard.

**storage**

The extension stores the user’s Shield on/off choice, pricing mode (ratio scale or redact), backend URL, custom terms that must always be anonymized, and the session vault that maps tokens back to original values. The vault is kept in chrome.storage.session so it can be cleared from the popup and is dropped when the browser session ends. Settings are kept in chrome.storage.local. No other data is stored.

**Host permission: https://web-production-1d2d26c8.up.railway.app/***

The extension sends only the chat text or file the user chose to shield to the SuperNegotiate Shield backend, which anonymizes it and returns tokens. The sanitized text is then placed in the chat composer. The backend is the hosted Shield service at this address.

**Host permission: http://localhost/* and http://127.0.0.1/***

A buyer can point the popup at a Shield server they run on their own machine. The extension uses these hosts only for that same anonymize request. It does not read other local services.

**Content scripts on https://chatgpt.com/*, https://chat.openai.com/*, https://claude.ai/*, and https://gemini.google.com/***

These are the only pages where the extension runs. It adds the Shield bar, reads the composer only when the user sends a message or clicks Shield & Send or Shield file, and restores tokens inside the assistant reply on that page. It does not run on any other website.

The extension does not request `<all_urls>`, the `tabs` permission, or remote code.

## Privacy practices

In the privacy tab, disclose that the extension handles user content the person chooses to shield. Select these practices:

- **Data is not sold** to third parties.
- **Data is not used or transferred for purposes unrelated** to anonymizing the text the user chose to send.
- **Data is not used or transferred to determine creditworthiness** or for lending.
- **Data use complies with the Limited Use policy** for the Chrome Web Store.

Data types that may be present in text the user chooses to shield, and that are sent to the configured Shield backend only for anonymization:

- Personally identifiable information (names, phone numbers, email addresses, national IDs the user pastes)
- Financial and payment information (prices, bank details, tax IDs the user pastes)
- Website content (the chat composer text and the file the user picks)

Do not check health, location, web history, or authentication information. The extension does not collect those.

Certification: the developer does not sell user data and does not use it for advertising.

## Store assets in this folder

| File | Size |
| --- | --- |
| icon-128x128.png | 128×128 |
| promo-small-440x280.png | 440×280 |
| screenshot-1-1280x800.png | 1280×800 workspace |
| screenshot-2-1280x800.png | 1280×800 inspector |

Upload `supernegotiate-shield-cws-upload.zip` as the package. Do not zip the folder again; `manifest.json` is already at the root of the archive.

## Upload checklist

1. Sign in at https://chrome.google.com/webstore/devconsole with the publisher account that will own SuperNegotiate Shield. Pay the one-time developer registration fee if this is the first item on the account.
2. Click **Add new item** and upload `supernegotiate-shield-cws-upload.zip`. If the dashboard says the manifest is missing, the zip was wrapped in an extra folder. Upload this file as-is.
3. Paste the title, summary, and detailed description from this file. Set category to **Productivity** and language to **English**.
4. Set the homepage to https://web-production-1d2d26c8.up.railway.app and the privacy policy to https://web-production-1d2d26c8.up.railway.app/privacy. Open the privacy URL once and confirm it shows the 12 December 2026 policy and support@supernegotiate.com.
5. Upload `icon-128x128.png`, `promo-small-440x280.png`, `screenshot-1-1280x800.png`, and `screenshot-2-1280x800.png`.
6. Open **Privacy** and apply the disclosures above. Paste the permission justifications exactly where the dashboard lists `storage` and each host permission.
7. Under **Distribution**, choose the regions you want. Leave the listing unlisted only if you are doing a private review first; otherwise choose public.
8. Submit for review. When the item is approved, copy the store URL (it looks like `https://chromewebstore.google.com/detail/...`) into the Shield server environment as `CHROME_WEB_STORE_URL` and redeploy. The Extension tab then shows **Add to Chrome**.
