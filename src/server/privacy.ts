export function privacyPolicyHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Privacy Policy — SuperNegotiate Shield</title>
  <style>
    :root { color: #142033; background: #eef2f4; font: 16px/1.55 "Segoe UI", "Avenir Next", sans-serif; }
    body { margin: 0; }
    header, main, footer { max-width: 760px; margin: 0 auto; padding: 28px 20px; }
    header { display: flex; justify-content: space-between; align-items: end; gap: 16px; }
    a { color: #0f6e56; }
    h1 { font-size: 34px; letter-spacing: -0.03em; margin: 8px 0; }
    h2 { font-size: 20px; margin: 28px 0 8px; }
    .kicker { letter-spacing: 0.14em; text-transform: uppercase; font-size: 12px; color: #8d6840; }
    article { background: white; border: 1px solid #d7e0e8; border-radius: 16px; padding: 8px 28px 28px; }
    footer { color: #5d6d80; font-size: 14px; }
  </style>
</head>
<body>
  <header>
    <div>
      <div class="kicker">SuperNegotiate Shield</div>
      <h1>Privacy policy</h1>
    </div>
    <a href="/">Back to the workspace</a>
  </header>
  <main>
    <article>
      <p>Effective date: 12 December 2026. This policy describes the SuperNegotiate Shield web app and the SuperNegotiate Shield Chrome extension.</p>
      <h2>What we process</h2>
      <p>Shield processes only the text and files you explicitly choose to anonymize. In the web workspace, that is text you paste, files you upload, and the sample scenarios you load. In the Chrome extension, that is the chat message you send or the file you pick with Shield file on chatgpt.com, chat.openai.com, claude.ai, or gemini.google.com.</p>
      <p>That content may include supplier names, contact details, national IDs, phone numbers, tax identifiers, bank details, and prices, because those are the fields the product is designed to shield. Shield does not read your other browsing, your email, or pages you have not opened in a supported chat.</p>
      <h2>How data is handled</h2>
      <p>Anonymization and ratio-preserving price scaling happen in server memory for the request, or in the extension's built-in anonymizer if the backend cannot be reached. The session vault that maps tokens back to original values is kept in memory on the server for that browser session, and in the extension it is kept in Chrome session storage on your device. You can clear the extension vault from the popup at any time. Closing the browser session drops it.</p>
      <p>We do not use your shielded content to train models. We do not sell it. We do not share it with advertisers or data brokers. The only outbound transfer is the one you start: sanitized text is placed into the chat composer so ChatGPT, Claude, or Gemini can answer, and the original values are restored locally in the page from your vault.</p>
      <p>API keys you type into the web workspace stay in server memory for that session and are used only to call the model you select. They are not written to disk by this prototype.</p>
      <h2>Chrome extension permissions</h2>
      <p>The extension requests only what that behavior requires:</p>
      <ul>
        <li><strong>storage</strong> — saves your Shield on/off setting, pricing mode, backend URL, custom terms, and the session vault in browser storage.</li>
        <li><strong>Host access to chatgpt.com, chat.openai.com, claude.ai, and gemini.google.com</strong> — injects the Shield bar and reads only the composer text or file you choose to send, then restores tokens in the assistant reply on that page.</li>
        <li><strong>Host access to the configured Shield backend</strong> — by default <a href="https://web-production-1d2d26c8.up.railway.app">https://web-production-1d2d26c8.up.railway.app</a>, plus localhost for a Shield server you run yourself. The extension sends the text or file you chose so that server can anonymize it.</li>
      </ul>
      <p>The extension does not request access to all websites, does not use the tabs permission, and does not download or run remote code.</p>
      <h2>Contact</h2>
      <p>Questions about this policy: <a href="mailto:support@supernegotiate.com">support@supernegotiate.com</a>.</p>
    </article>
  </main>
  <footer>SuperNegotiate Shield · Global enterprise procurement anonymization</footer>
</body>
</html>`
}
