import { deflateSync } from 'node:zlib'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const extensionDir = path.join(root, 'extension')
const outFile = path.join(root, 'dist', 'supernegotiate-shield-extension.zip')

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
  const radius = size * 0.36
  for (let y = 0; y < size; y += 1) {
    raw.push(0)
    for (let x = 0; x < size; x += 1) {
      const dx = x + 0.5 - size / 2
      const dy = y + 0.5 - size / 2
      const inside = dx * dx + dy * dy <= radius * radius
      raw.push(inside ? 15 : 0, inside ? 110 : 0, inside ? 86 : 0, inside ? 255 : 0)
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
    zip.file(relative, await readFile(file))
  }
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  await mkdir(path.dirname(outFile), { recursive: true })
  await writeFile(outFile, buffer)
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
