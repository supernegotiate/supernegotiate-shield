import type { ReactNode } from 'react'

export function Markdown({ source }: { source: string }) {
  const lines = source.split('\n')
  const blocks: ReactNode[] = []
  let index = 0
  let key = 0
  while (index < lines.length) {
    const line = lines[index]
    if (line.startsWith('|')) {
      const table: string[] = []
      while (index < lines.length && lines[index].startsWith('|')) table.push(lines[index++])
      blocks.push(<Table key={key++} lines={table} />)
      continue
    }
    if (line.startsWith('- ')) {
      const items: string[] = []
      while (index < lines.length && lines[index].startsWith('- ')) items.push(lines[index++].slice(2))
      blocks.push(
        <ul key={key++}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>
              <Inline text={item} />
            </li>
          ))}
        </ul>,
      )
      continue
    }
    if (!line.trim()) {
      index += 1
      continue
    }
    blocks.push(
      <p key={key++}>
        <Inline text={line} />
      </p>,
    )
    index += 1
  }
  return <div className="md">{blocks}</div>
}

function Table({ lines }: { lines: string[] }) {
  const rows = lines
    .filter((line) => !/^\|\s*-+/.test(line.replace(/\|/g, '|').trim()) && !/^\|?\s*:?-{3,}/.test(line))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
    .filter((row) => !row.every((cell) => /^:?-{3,}:?$/.test(cell)))
  if (!rows.length) return null
  const [head, ...body] = rows
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {head.map((cell, index) => (
              <th key={index}>
                <Inline text={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>
                  <Inline text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Inline({ text }: { text: string }) {
  const chunks = text.split(/(\*\*[^*]+\*\*)/g)
  return (
    <>
      {chunks.map((chunk, index) =>
        chunk.startsWith('**') && chunk.endsWith('**') ? <strong key={index}>{chunk.slice(2, -2)}</strong> : <span key={index}>{chunk}</span>,
      )}
    </>
  )
}
