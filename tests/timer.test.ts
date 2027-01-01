import { readFileSync } from 'node:fs'
import { afterEach, expect, test, vi } from 'vitest'

// Plain JavaScript, so what is pasted into Cloudflare is the same file as here.
const { default: timer } = await import(new URL('../scripts/timer.js', import.meta.url).href)
const start = (status: (url: string) => number) => {
  const calls = vi.fn(async (url: string, _options: RequestInit) => new Response(null, { status: status(url) }))
  vi.stubGlobal('fetch', calls)
  return { calls, done: timer.scheduled({}, { GITHUB_KEY: 'made-up' }) as Promise<void> }
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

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

// 9 in the morning in New Orleans.
const morning = async (reply: () => Promise<Response>, now = '2026-12-28T15:00:00Z') => {
  vi.useFakeTimers({ now: new Date(now) })
  const calls = vi.fn(reply)
  vi.stubGlobal('fetch', calls)
  const send = vi.fn(async (_message: Record<string, string>) => {})
  await timer.scheduled({ cron: '0 15 * * *' }, { NUMBERS: 'https://numbers.test/summary.json', EMAIL: { send }, OWNER: 'owner@example.com' })
  expect(calls.mock.calls).toEqual([['https://numbers.test/summary.json']]) // so it never starts a job
  return send
}

test('no email when the numbers were checked today', async () => {
  expect(await morning(async () => Response.json({ checkedAt: '2026-12-28' }))).not.toHaveBeenCalled()
})

test('today is the date in New Orleans, even when it is already tomorrow in UTC', async () => {
  expect(await morning(async () => Response.json({ checkedAt: '2026-12-28' }), '2026-12-29T03:00:00Z')).not.toHaveBeenCalled()
})

test('one email to the owner when the numbers are old, unreadable or out of reach', async () => {
  for (const [reply, says] of [
    [async () => Response.json({ checkedAt: '2026-12-27' }), 'Last update: 2026-12-27.'],
    [async () => new Response('<!doctype html>'), "Last update: couldn't be read."],
    [async () => Response.json(null), "Last update: couldn't be read."],
    [async () => { throw new Error('offline') }, "Last update: couldn't be read."],
  ] as const) {
    const send = await morning(reply)
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0]![0]).toMatchObject({ to: 'owner@example.com', from: 'hello@whereyatpothole.org', text: expect.stringContaining(says) })
  }
})

test('both workflows can be started this way, and neither also waits for GitHub\'s own schedule', () => {
  for (const name of ['daily', 'dev']) {
    const workflow = readFileSync(`.github/workflows/${name}.yml`, 'utf8')
    expect(workflow).toContain('  workflow_dispatch:\n')
    expect(workflow).not.toContain('schedule:')
  }
})
