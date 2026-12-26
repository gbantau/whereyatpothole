import { readFileSync } from 'node:fs'
import { afterEach, expect, test, vi } from 'vitest'

// Plain JavaScript, so what is pasted into Cloudflare is the same file as here.
const { default: timer } = await import(new URL('../scripts/timer.js', import.meta.url).href)
const start = (status: (url: string) => number) => {
  const calls = vi.fn(async (url: string, _options: RequestInit) => new Response(null, { status: status(url) }))
  vi.stubGlobal('fetch', calls)
  return { calls, done: timer.scheduled({}, { GITHUB_KEY: 'made-up' }) as Promise<void> }
}
afterEach(() => vi.unstubAllGlobals())

test('the timer starts the data job and dev on main, and never accepts held numbers or starts a release', async () => {
  const { calls, done } = start(() => 204)
  await done
  expect(calls.mock.calls.map(([url]) => url)).toEqual(['daily', 'dev'].map((name) =>
    `https://api.github.com/repos/gbantau/whereyatpothole/actions/workflows/${name}.yml/dispatches`))
  for (const [, { method, headers, body }] of calls.mock.calls) {
    expect(method).toBe('POST')
    expect(headers).toMatchObject({ authorization: 'Bearer made-up' })
    expect(JSON.parse(body as string)).toEqual({ ref: 'main' })
  }
})

test('one refused start fails loudly in Cloudflare, without showing the key, and the other still starts', async () => {
  for (const refused of ['daily', 'dev']) {
    const { calls, done } = start((url) => url.includes(`/${refused}.yml`) ? 403 : 204)
    await expect(done).rejects.toThrow(refused === 'daily'
      ? /^GitHub answered 403 for daily and 204 for dev$/
      : /^GitHub answered 204 for daily and 403 for dev$/)
    expect(calls).toHaveBeenCalledTimes(2)
  }
})

test('both workflows can be started this way, and neither also waits for GitHub\'s own schedule', () => {
  for (const name of ['daily', 'dev']) {
    const workflow = readFileSync(`.github/workflows/${name}.yml`, 'utf8')
    expect(workflow).toContain('  workflow_dispatch:\n')
    expect(workflow).not.toContain('schedule:')
  }
})
