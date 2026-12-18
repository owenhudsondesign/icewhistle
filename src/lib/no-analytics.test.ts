import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// The privacy page promises no analytics of any kind. These tests fail if an
// analytics package or script is added back.
const PACKAGES =
  /@vercel\/(analytics|speed-insights)|posthog|mixpanel|plausible|@sentry|@amplitude/i

// Matches imports and script addresses only, since the privacy and about pages
// name several of these services to say the app does not use them.
const LOADED =
  /(from|import|require)\s*\(?\s*['"][^'"]*(@vercel\/(analytics|speed-insights)|posthog|mixpanel|plausible|@sentry|@amplitude)|_vercel\/(insights|speed-insights)|googletagmanager\.com|google-analytics\.com|plausible\.io/i

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(tsx?|jsx?)$/.test(file) && !/\.test\./.test(file))
    .map((file) => join(dir, file))

describe('no analytics', () => {
  it('has no analytics package installed', () => {
    const { dependencies, devDependencies } = JSON.parse(readFileSync('package.json', 'utf8'))
    const names = Object.keys({ ...dependencies, ...devDependencies })

    expect(names.filter((name) => PACKAGES.test(name))).toEqual([])
  })

  it('loads no analytics from the source', () => {
    const files = sourceFiles('src')

    expect(files.length).toBeGreaterThan(0)
    expect(files.filter((file) => LOADED.test(readFileSync(file, 'utf8')))).toEqual([])
  })
})
