import type { EntityHit } from '../engine/types'

const TOKEN_OR_MONEY =
  /(\[[A-Z]+(?:_[A-Z]+)*_\d+\])|((?:USD|EUR|GBP|JPY|CNY|INR|CHF|AUD|CAD|SGD|AED|SAR|ZAR|BRL|MXN|SEK|NOK|DKK|KRW|\$|€|£|¥|₹)\s*\d[\d,]*(?:\.\d{1,2})?|\d{1,3}(?:,\d{3})+\.\d{2})/g

export function HighlightedText({ text, entities }: { text: string; entities?: EntityHit[] }) {
  if (!entities?.length) return <WireText text={text} />
  const ordered = [...entities].filter((entity) => entity.start >= 0 && entity.end > entity.start && entity.end <= text.length).sort((a, b) => a.start - b.start)
  const parts: { text: string; type?: string }[] = []
  let cursor = 0
  for (const entity of ordered) {
    if (entity.start < cursor) continue
    if (entity.start > cursor) parts.push({ text: text.slice(cursor, entity.start) })
    parts.push({ text: text.slice(entity.start, entity.end), type: entity.type })
    cursor = entity.end
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) })
  return (
    <pre className="mono-block">
      {parts.map((part, index) =>
        part.type ? (
          <mark key={index} className={`ent ent-${part.type}`}>
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </pre>
  )
}

export function WireText({ text }: { text: string }) {
  const parts = text.split(TOKEN_OR_MONEY)
  return (
    <pre className="mono-block wire-text">
      {parts.map((part, index) => {
        if (!part) return null
        if (/^\[[A-Z]/.test(part)) {
          const type = part.slice(1, part.lastIndexOf('_'))
          return (
            <mark key={index} className={`tok tok-${type}`}>
              {part}
            </mark>
          )
        }
        if (/^(?:USD|EUR|GBP|JPY|CNY|INR|CHF|AUD|CAD|SGD|AED|SAR|ZAR|BRL|MXN|SEK|NOK|DKK|KRW|\$|€|£|¥|₹|\d)/.test(part) && /\d/.test(part)) {
          return (
            <mark key={index} className="tok tok-money">
              {part}
            </mark>
          )
        }
        return <span key={index}>{part}</span>
      })}
    </pre>
  )
}
