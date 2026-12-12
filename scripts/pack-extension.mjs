import { deflateSync } from 'node:zlib'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const extensionDir = path.join(root, 'extension')
const outFile = path.join(root, 'dist', 'supernegotiate-shield-extension.zip')
const cwsFile = path.join(root, 'dist', 'supernegotiate-shield-cws-upload.zip')

function crc32(buffer) {
  let crc = ~0
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  return ~crc >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

export function png(size) {
  const raw = []
  for (let y = 0; y < size; y += 1) {
    raw.push(0)
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5) / size
      const ny = (y + 0.5) / size
      let inside = false
      if (ny > 0.12 && ny <= 0.62) inside = Math.abs(nx - 0.5) < 0.34
      else if (ny > 0.62 && ny < 0.9) inside = Math.abs(nx - 0.5) < 0.34 * (1 - (ny - 0.62) / 0.28)
      const check = ny > 0.38 && ny < 0.62 && Math.abs(nx - 0.5 + (0.48 - ny) * 0.15) < 0.045
      if (check && inside) raw.push(231, 244, 239, 255)
      else if (inside) raw.push(15, 110, 86, 255)
      else raw.push(0, 0, 0, 0)
    }
  }
  const compressed = deflateSync(Buffer.from(raw))
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', compressed), chunk('IEND', Buffer.alloc(0))])
}

async function ensureIcons() {
  const dir = path.join(extensionDir, 'icons')
  await mkdir(dir, { recursive: true })
  for (const size of [16, 48, 128]) {
    await writeFile(path.join(dir, `icon${size}.png`), png(size))
  }
}

export async function packExtension() {
  await ensureIcons()
  const zip = new JSZip()
  const entries = await walk(extensionDir)
  for (const file of entries) {
    const relative = path.relative(extensionDir, file).split(path.sep).join('/')
    if (relative.split('/').some((part) => part.startsWith('.') || part === '.DS_Store')) continue
    zip.file(relative, await readFile(file))
  }
  if (!zip.file('manifest.json')) throw new Error('manifest.json must be at the extension root')
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  await mkdir(path.dirname(outFile), { recursive: true })
  await writeFile(outFile, buffer)
  await writeFile(cwsFile, buffer)
  return buffer
}

async function walk(dir) {
  const found = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...(await walk(full)))
    else found.push(full)
  }
  return found
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const buffer = await packExtension()
  console.log(`Wrote ${outFile} (${buffer.length} bytes)`)
}
