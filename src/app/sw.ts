/// <reference lib="webworker" />

import { defaultCache } from '@serwist/next/worker'
import type { PrecacheEntry, SerwistGlobalConfig, RuntimeCaching } from 'serwist'
import { CacheFirst, ExpirationPlugin, NetworkFirst, Serwist } from 'serwist'
import {
  SW_CACHE,
  OFFLINE_FALLBACK_URL,
  isAlertsRequest,
  isDocumentRequest,
  isKnowYourRightsRequest,
  isStaleCache,
  isTranslationRequest,
} from '@/lib/sw-routes'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

/**
 * Offline caching for ICEwhistle.
 *
 * The routing predicates live in `@/lib/sw-routes` so they can be unit
 * tested; a worker file cannot be. Migrated from next-pwa, which is
 * unmaintained and does not work past Next 14.
 */
const appCache: RuntimeCaching[] = [
  {
    matcher: ({ url }) => isTranslationRequest(url),
    handler: new CacheFirst({
      cacheName: SW_CACHE.translations.name,
      plugins: [
        new ExpirationPlugin({
          maxEntries: SW_CACHE.translations.maxEntries,
          maxAgeSeconds: SW_CACHE.translations.maxAgeSeconds,
        }),
      ],
    }),
  },
  {
    matcher: ({ url }) => isKnowYourRightsRequest(url),
    handler: new CacheFirst({
      cacheName: SW_CACHE.knowYourRights.name,
      plugins: [
        new ExpirationPlugin({
          maxAgeSeconds: SW_CACHE.knowYourRights.maxAgeSeconds,
        }),
      ],
    }),
  },
  {
    matcher: ({ url }) => isAlertsRequest(url),
    handler: new NetworkFirst({
      cacheName: SW_CACHE.alerts.name,
      networkTimeoutSeconds: SW_CACHE.alerts.networkTimeoutSeconds,
    }),
  },
  ...defaultCache,
]

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: appCache,
  fallbacks: {
    entries: [
      {
        url: OFFLINE_FALLBACK_URL,
        matcher: ({ request }) => isDocumentRequest(request),
      },
    ],
  },
})

serwist.addEventListeners()

/**
 * Remove caches left by next-pwa, which this worker replaced.
 *
 * They are never read again but still take up storage on the device of anyone
 * who installed the app before the migration. Runs once on activation, after
 * Serwist has set up its own caches, and never touches a cache this worker
 * owns.
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names.filter(isStaleCache).map((name) => caches.delete(name))
      )
    )
  )
})
