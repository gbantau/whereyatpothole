import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Loosening either of these lets something new run or be contacted, so it takes a change here on purpose.
const rule = (name: string) => readFileSync('public/_headers', 'utf8').match(new RegExp(`[ ;]${name} ([^;\n]+)`))![1]

test("the only outside script is Cloudflare's visit counter, which reports back to our own site", () => {
  expect(rule('script-src')).toBe("'self' https://static.cloudflareinsights.com")
  expect(rule('connect-src')).toBe("'self' https://tiles.openfreemap.org")
})
