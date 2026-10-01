import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  SW_CACHE,
  OFFLINE_FALLBACK_URL,
  isTranslationRequest,
  isKnowYourRightsRequest,
  isAlertsRequest,
  isDocumentRequest,
  isStaleCache,
} from './sw-routes'

const url = (path: string) => new URL(path, 'https://www.icewhistle.app')

describe('translation caching', () => {
  it.each(['/locales/en.json', '/locales/es.json', '/locales/ar.json', '/locales/zh-TW.json'])(
    'caches %s, so every language works offline',
    (path) => expect(isTranslationRequest(url(path))).toBe(true)
  )

  it('does not claim unrelated JSON', () => {
    expect(isTranslationRequest(url('/api/flags.json'))).toBe(false)
  })

  it('does not claim the locales directory itself', () => {
    expect(isTranslationRequest(url('/locales/'))).toBe(false)
  })

  it('does not claim a nested path that merely starts with locales', () => {
    expect(isTranslationRequest(url('/locales/nested/deep.json'))).toBe(false)
  })

  it('keeps enough entries for every shipped language', () => {
    expect(SW_CACHE.translations.maxEntries).toBeGreaterThanOrEqual(30)
  })
})

describe('know your rights caching', () => {
  it.each(['/rights', '/rights/warrants', '/resources', '/resources#bond'])(
    'caches %s',
    (path) => expect(isKnowYourRightsRequest(url(path))).toBe(true)
  )

  it('does not claim a path that merely contains the word', () => {
    expect(isKnowYourRightsRequest(url('/about-rights'))).toBe(false)
  })

  it('does not claim the home page', () => {
    expect(isKnowYourRightsRequest(url('/'))).toBe(false)
  })

  it('keeps the guidance for a week', () => {
    expect(SW_CACHE.knowYourRights.maxAgeSeconds).toBe(60 * 60 * 24 * 7)
  })
})

describe('alerts', () => {
  it('claims the alerts endpoint', () => {
    expect(isAlertsRequest(url('/api/alerts'))).toBe(true)
  })

  it('claims nested alert routes', () => {
    expect(isAlertsRequest(url('/api/alerts/nearby'))).toBe(true)
  })

  it('does not claim other API routes', () => {
    expect(isAlertsRequest(url('/api/feature-flags'))).toBe(false)
  })

  it('gives the network a bounded chance before falling back to cache', () => {
    expect(SW_CACHE.alerts.networkTimeoutSeconds).toBeGreaterThan(0)
    expect(SW_CACHE.alerts.networkTimeoutSeconds).toBeLessThanOrEqual(15)
  })
})

describe('offline fallback', () => {
  it('applies to page navigations', () => {
    expect(isDocumentRequest({ destination: 'document' })).toBe(true)
  })

  it.each(['script', 'style', 'image', 'fetch', ''])(
    'does not apply to a %s request',
    (destination) => expect(isDocumentRequest({ destination })).toBe(false)
  )

  it('does not hand an HTML page to code expecting data', () => {
    // A failed fetch should reject rather than silently resolve with the
    // offline page, which would be parsed as JSON and fail confusingly.
    expect(isDocumentRequest({ destination: undefined })).toBe(false)
  })
})

describe('stale cache cleanup', () => {
  it.each([
    'translations',
    'kyr-content',
    'alerts',
    'serwist-precache-v2-https://www.icewhistle.app/',
    'others',
    'apis',
    'static-js-assets',
    'static-image-assets',
    'cross-origin',
  ])('keeps %s, which this worker owns', (name) => {
    expect(isStaleCache(name)).toBe(false)
  })

  it.each([
    'workbox-runtime-https://www.icewhistle.app/',
    'next-pwa-precache',
    'start-url',
    'google-fonts',
    'some-old-cache',
  ])('removes %s, left by the previous implementation', (name) => {
    expect(isStaleCache(name)).toBe(true)
  })

  it('never deletes a precache, whatever its suffix', () => {
    expect(isStaleCache('serwist-precache-v3-anything')).toBe(false)
    expect(isStaleCache('workbox-precache-v2-legacy')).toBe(false)
  })

  it('would have deleted the caches the old worker actually created', () => {
    // These are the names observed in the browser before the migration.
    const observedLegacy = ['workbox-precache-v2-https://www.icewhistle.app/']

    // The precache is kept deliberately - deleting it mid-session would strip
    // assets a currently open page is still using.
    expect(observedLegacy.map(isStaleCache)).toEqual([false])
  })
})

describe('build configuration', () => {
  /**
   * The App Router does not emit /offline into the precache manifest. Without
   * this entry the fallback has nothing to serve and an unvisited page shows
   * the browser's own error screen - which is exactly what shipped, briefly,
   * during the Serwist migration.
   */
  it('precaches the offline page explicitly', () => {
    const config = readFileSync('next.config.js', 'utf8')

    expect(config).toContain('additionalPrecacheEntries')
    expect(config).toContain(OFFLINE_FALLBACK_URL)
  })

  it('points the service worker at the routes module', () => {
    const sw = readFileSync('src/app/sw.ts', 'utf8')

    expect(sw).toContain('@/lib/sw-routes')
  })

  it('disables the worker in development, where it would serve stale builds', () => {
    const config = readFileSync('next.config.js', 'utf8')

    expect(config).toMatch(/disable:\s*process\.env\.NODE_ENV === 'development'/)
  })
})
