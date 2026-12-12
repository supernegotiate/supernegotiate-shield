import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import JSZip from 'jszip'
import { afterAll, describe, expect, it } from 'vitest'
import { packExtension } from '../scripts/pack-extension.mjs'
import { buildApp } from '../src/server/app'

describe('chrome extension package', () => {
  const apps: { close: () => Promise<void> }[] = []
  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()))
  })

  it('ships a Manifest V3 package for the three chat sites', async () => {
    for (const file of ['extension/content.js', 'extension/fallback.js', 'extension/background.js', 'extension/popup.js']) {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })
    }
    JSON.parse(readFileSync('extension/manifest.json', 'utf8'))
    const buffer = await packExtension()
    const zip = await JSZip.loadAsync(buffer)
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'))
    expect(manifest.manifest_version).toBe(3)
    expect(manifest.content_scripts[0].matches).toEqual(
      expect.arrayContaining(['https://chatgpt.com/*', 'https://chat.openai.com/*', 'https://claude.ai/*', 'https://gemini.google.com/*']),
    )
    expect(manifest.name).toBe('SuperNegotiate Shield — AI Anonymizer for Procurement')
    expect(manifest.short_name).toBe('SN Shield')
    expect(manifest.description.length).toBeLessThanOrEqual(132)
    expect(manifest.homepage_url).toBe('https://web-production-1d2d26c8.up.railway.app')
    expect(manifest.permissions).toEqual(['storage'])
    expect(manifest.optional_host_permissions).toBeUndefined()
    expect(JSON.stringify(manifest)).not.toContain('<all_urls>')
    expect(JSON.stringify(manifest)).not.toContain('https://*/*')
    const names = Object.keys(zip.files).filter((name) => !name.endsWith('/'))
    expect(names).toContain('manifest.json')
    expect(names.some((name) => name.includes('.DS_Store') || name.split('/').some((part) => part.startsWith('.')))).toBe(false)
    expect(names.some((name) => name !== 'manifest.json' && name.endsWith('/manifest.json'))).toBe(false)
    expect(manifest.content_scripts[0].js).toEqual(['fallback.js', 'content.js'])
    expect(await zip.file('fallback.js')!.async('string')).toContain('ShieldFallback')
    expect(await zip.file('popup.js')!.async('string')).toContain('web-production-1d2d26c8.up.railway.app')
  })

  it('serves the zip from the extension download route', async () => {
    await packExtension()
    const app = await buildApp()
    apps.push(app)
    const response = await app.inject({ method: 'GET', url: '/api/extension/download' })
    expect(response.statusCode).toBe(200)
    expect(String(response.headers['content-disposition'])).toContain('supernegotiate-shield-extension.zip')
    const zip = await JSZip.loadAsync(response.rawPayload)
    expect(zip.file('manifest.json')).toBeTruthy()
  })

  it('falls back to a local anonymizer that catches Etisalat and Ahmed', () => {
    const context = vm.createContext({ console })
    vm.runInContext(readFileSync('extension/fallback.js', 'utf8'), context)
    const fallback = (context as { ShieldFallback: { anonymize: (text: string, options: { pricingMode: string }) => { sanitized: string; zeroLeak: boolean; vault: unknown }; rehydrate: (text: string, vault: unknown) => string } }).ShieldFallback
    const text = 'Quote from Etisalat — contact Ahmed on +971 50 123 4567 for AED 1,250,000'
    const result = fallback.anonymize(text, { pricingMode: 'redact' })
    expect(result.sanitized).not.toMatch(/Etisalat|Ahmed|\+971|1,250,000/)
    expect(result.sanitized).toContain('[SUPPLIER_1]')
    expect(result.sanitized).toContain('[CONTACT_1]')
    expect(result.zeroLeak).toBe(true)
    expect(fallback.rehydrate(result.sanitized, result.vault)).toContain('Etisalat')
    expect(fallback.rehydrate(result.sanitized, result.vault)).toContain('Ahmed')
    const us = fallback.anonymize('Quote from Cisco — contact Ahmed on +1 415 555 0199', { pricingMode: 'redact' })
    expect(us.sanitized).toContain('[CONTACT_1] on')
    expect(us.sanitized).not.toContain('Ahmed')
    expect(us.sanitized).not.toContain('415')
  })
})
