import type { ProviderId } from '../shared/types'
import { demoAnswer } from '../engine/demoAnalyst'
import type { PricingMode } from '../engine/types'

export const SHIELD_SYSTEM = `You are the procurement analyst inside SuperNegotiate Shield.

The messages you see have already been anonymized:
- Bracket tokens such as [SUPPLIER_1], [BUYER_1], [CONTACT_1], [EMAIL_1], [PHONE_1], [EMIRATES_ID_1], [PASSPORT_1], [IBAN_1], [BANK_ACCOUNT_1], [TRN_1], [SWIFT_1], [PO_1], [CONTRACT_1], [RFP_1], [ADDRESS_1], [SKU_1], [PROJECT_1], [PRICE_1], and [AMOUNT_1] replace real procurement data.
- Copy every token exactly, including the brackets and the index. Never guess the real name, number, or identifier behind a token.
- Money is either a [PRICE_n] / [AMOUNT_n] token or a figure that has been uniformly scaled. Quote the figures you were given. You may add, subtract, and calculate percentages. Percentages are meaningful. Do not invent a conversion factor and do not try to unscale anything.
- If prices are tokens, say plainly that you cannot rank bids numerically.
- Write a concise executive briefing in markdown: a recommendation sentence, a comparison table when several bids are present, commercial notes grounded only in the text, and risk flags. Do not invent clauses, certifications, or prices that are not in the source.
- Refer to parties by their tokens every time you mention them so the buyer workspace can restore names.`

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export class ProviderError extends Error {
  statusCode = 502
}

export function providerFromModel(model: string): ProviderId {
  const value = model.toLowerCase()
  if (value.includes('claude') || value.includes('anthropic')) return 'anthropic'
  if (value.includes('gemini') || value.includes('google')) return 'gemini'
  return 'openai'
}

export async function complete(input: {
  demo: boolean
  provider: ProviderId
  model: string
  apiKey?: string
  pricingMode: PricingMode
  document: string
  question: string
  messages: ChatMessage[]
}): Promise<{ text: string; model: string }> {
  if (input.demo || !input.apiKey) {
    return {
      model: 'shield-demo',
      text: demoAnswer({ document: input.document, question: input.question, pricingMode: input.pricingMode }),
    }
  }
  if (input.provider === 'anthropic') return anthropic(input.apiKey, input.model, input.messages)
  if (input.provider === 'gemini') return gemini(input.apiKey, input.model, input.messages)
  return openai(input.apiKey, input.model, input.messages)
}

async function openai(apiKey: string, model: string, messages: ChatMessage[]) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [{ role: 'system', content: SHIELD_SYSTEM }, ...messages.filter((message) => message.role !== 'system')],
    }),
    signal: AbortSignal.timeout(45000),
  })
  const payload = await readJson(response)
  if (!response.ok) throw new ProviderError(providerMessage('OpenAI', response.status, payload))
  const text = payload?.choices?.[0]?.message?.content
  if (typeof text !== 'string' || !text.trim()) throw new ProviderError('OpenAI returned an empty completion.')
  return { text, model }
}

async function anthropic(apiKey: string, model: string, messages: ChatMessage[]) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 1800,
      system: SHIELD_SYSTEM,
      messages: mergeRoles(messages.filter((message) => message.role !== 'system').map((message) => ({
        role: message.role === 'assistant' ? 'assistant' as const : 'user' as const,
        content: message.content,
      }))),
    }),
    signal: AbortSignal.timeout(45000),
  })
  const payload = await readJson(response)
  if (!response.ok) throw new ProviderError(providerMessage('Anthropic', response.status, payload))
  const text = payload?.content?.find((part: { type?: string; text?: string }) => part.type === 'text')?.text
  if (typeof text !== 'string' || !text.trim()) throw new ProviderError('Anthropic returned an empty completion.')
  return { text, model }
}

async function gemini(apiKey: string, model: string, messages: ChatMessage[]) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SHIELD_SYSTEM }] },
        contents: messages
          .filter((message) => message.role !== 'system')
          .map((message) => ({
            role: message.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: message.content }],
          })),
      }),
      signal: AbortSignal.timeout(45000),
    },
  )
  const payload = await readJson(response)
  if (!response.ok) throw new ProviderError(providerMessage('Gemini', response.status, payload))
  const text = payload?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? '').join('')
  if (typeof text !== 'string' || !text.trim()) throw new ProviderError('Gemini returned an empty completion.')
  return { text, model }
}

function mergeRoles(messages: { role: 'user' | 'assistant'; content: string }[]) {
  const merged: { role: 'user' | 'assistant'; content: string }[] = []
  for (const message of messages) {
    const prev = merged[merged.length - 1]
    if (prev && prev.role === message.role) prev.content = `${prev.content}\n\n${message.content}`
    else merged.push({ ...message })
  }
  if (merged[0]?.role === 'assistant') merged.unshift({ role: 'user', content: 'Review the procurement file.' })
  return merged
}

async function readJson(response: Response): Promise<any> {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return { raw: text.slice(0, 300) }
  }
}

function providerMessage(name: string, status: number, payload: any): string {
  const detail = payload?.error?.message || payload?.error?.status || payload?.message || ''
  const clean = String(detail).replace(/\s+/g, ' ').slice(0, 240)
  return clean ? `${name} rejected the shielded request (${status}): ${clean}` : `${name} rejected the shielded request (${status}).`
}
