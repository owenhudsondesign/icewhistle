/**
 * Routing rules for the service worker, kept out of the worker file so they
 * can be tested.
 *
 * These decide what survives with no connection. ICEwhistle is used by people
 * who may have no signal - in a basement, a detention waiting room, or on a
 * prepaid plan that has run out - so a regression here is invisible until
 * someone needs the app most. The worker itself cannot be unit tested without
 * a service worker environment; these predicates can.
 */

const DAY_IN_SECONDS = 60 * 60 * 24

export const SW_CACHE = {
  translations: {
    name: 'translations',
    maxEntries: 50,
    maxAgeSeconds: 30 * DAY_IN_SECONDS,
  },
  knowYourRights: {
    name: 'kyr-content',
    maxAgeSeconds: 7 * DAY_IN_SECONDS,
  },
  alerts: {
    name: 'alerts',
    networkTimeoutSeconds: 10,
  },
} as const

/** The page served for a navigation that cannot reach the network. */
export const OFFLINE_FALLBACK_URL = '/offline'

/** Every language file, so someone can switch language with no connection. */
export const isTranslationRequest = (url: URL): boolean =>
  /^\/locales\/[^/]+\.json$/.test(url.pathname)

/** Know-your-rights and resources pages, the content people need offline. */
export const isKnowYourRightsRequest = (url: URL): boolean =>
  /^\/(rights|resources)(\/|$)/.test(url.pathname)

/** Alerts are time sensitive, so the network wins when it is reachable. */
export const isAlertsRequest = (url: URL): boolean =>
  /^\/api\/alerts(\/|$)/.test(url.pathname)

/**
 * The offline fallback applies to page navigations only. A failed `fetch()`
 * for data should reject so the caller can handle it, rather than silently
 * receiving an HTML page where it expected JSON.
 */
export const isDocumentRequest = (request: {
  destination?: string
}): boolean => request.destination === 'document'

/**
 * Cache names this worker owns. Anything else in the cache store was left by
 * a previous implementation.
 */
const OWNED_CACHE_PREFIXES = ['serwist', 'workbox-precache'] as const

const OWNED_CACHE_NAMES: readonly string[] = [
  SW_CACHE.translations.name,
  SW_CACHE.knowYourRights.name,
  SW_CACHE.alerts.name,
  // Serwist's own runtime caches, created by its default caching rules.
  'others',
  'apis',
  'cross-origin',
  'static-data-assets',
  'static-js-assets',
  'static-style-assets',
  'static-image-assets',
  'static-font-assets',
  'next-data',
  'next-image',
  'google-fonts-webfonts',
  'google-fonts-stylesheets',
]

/**
 * Decides whether a cache left in the browser belongs to this worker.
 *
 * The app previously used next-pwa, which created its own differently named
 * caches. Those are not read any more but still occupy storage on the device
 * of anyone who installed before the migration - which matters on the cheap,
 * nearly-full phones a lot of this audience uses.
 */
export const isStaleCache = (cacheName: string): boolean => {
  if (OWNED_CACHE_NAMES.includes(cacheName)) return false
  if (OWNED_CACHE_PREFIXES.some((prefix) => cacheName.startsWith(prefix))) {
    return false
  }
  return true
}
