import { afterEach, expect, test, vi } from 'vitest'
import { build } from 'vite'
import worker from '../beta/worker.ts'

const NOTE = { kind: 'Confusing', text: 'What is this?\n@someone ![x](https://x.test/a.png)', page: '800 block of Teche St', address: 'https://beta.test/spot/800-block-of-teche-st', device: 'Safari on iPhone, 390 by 844', version: 'App version abc', problem: 'No errors noticed' }
const signedIn = `x.${btoa(JSON.stringify({ email: 'tester@example.com' }))}.x`
const send = (note: unknown = NOTE, headers: Record<string, string> = {}, path = '/feedback') =>
  worker.fetch(new Request(`https://beta.test${path}`, {
    method: 'POST', body: JSON.stringify(note), headers: { 'cf-access-jwt-assertion': signedIn, 'sec-fetch-site': 'same-origin', ...headers },
  }), { FEEDBACK_KEY: 'key' })
const github = (status = 201) => {
  const call = vi.fn(async (_url: string, _init: { body: string; headers: Record<string, string> }) => Response.json({ number: 84 }, { status }))
  vi.stubGlobal('fetch', call)
  return call
}
afterEach(() => vi.unstubAllGlobals())

test('a note becomes one issue in the private repository, with its page and who sent it', async () => {
  const call = github()
  expect(await (await send()).json()).toEqual({ number: 84 })
  expect(call).toHaveBeenCalledOnce()
  const [url, { body, headers }] = call.mock.calls[0]!
  expect(url).toBe('https://api.github.com/repos/gbantau/where-yat-pothole/issues')
  expect(headers.authorization).toBe('Bearer key')
  const issue = JSON.parse(body)
  expect(issue.title).toBe('Confusing: 800 block of Teche St')
  for (const part of [NOTE.address, NOTE.device, NOTE.version, NOTE.problem, 'tester@example.com']) expect(issue.body).toContain(part)
  // Every line is indented, so GitHub shows it as plain text and notifies nobody.
  for (const line of issue.body.split('\n')) expect(line).toMatch(/^ {4}/)
})

test.each([
  ['nobody is signed in', NOTE, { 'cf-access-jwt-assertion': '' }, 403],
  ['the sign-in is garbled', NOTE, { 'cf-access-jwt-assertion': 'a.b.c' }, 403],
  ['another site sends it', NOTE, { 'sec-fetch-site': 'cross-site' }, 403],
  ['the note is empty', { ...NOTE, text: '' }, {}, 400],
  ['the note is only spaces', { ...NOTE, text: ' \n' }, {}, 400],
  ['the note is too long', { ...NOTE, text: 'x'.repeat(2001) }, {}, 400],
  ['a part is not text', { ...NOTE, page: { a: 1 } }, {}, 400],
  ['a part is missing', { text: 'x' }, {}, 400],
  ['it is not an object', null, {}, 400],
])('nothing is filed when %s', async (_, note, headers, status) => {
  const call = github()
  expect((await send(note, headers as Record<string, string>)).status).toBe(status)
  expect(call).not.toHaveBeenCalled()
})

test('any other address is not found, and a refusal from GitHub is reported as a failure', async () => {
  github(401)
  expect((await send(NOTE, {}, '/other')).status).toBe(404)
  expect((await send()).status).toBe(502)
})

test.each([['vite.config.ts', false], ['beta/vite.config.ts', true]])('only the beta build has the box and the other languages: %s', async (configFile, there) => {
  vi.stubEnv('VITE_BETA', there ? 'abc' : '')
  const { output } = await build({ configFile, logLevel: 'silent', build: { write: false } }) as { output: { fileName: string; code?: string; source?: unknown }[] }
  expect(output.length).toBeGreaterThan(5)
  const has = (text: string) => output.some(({ code, source }) => `${code ?? source}`.includes(text))
  expect(has('/feedback') || has('.feedback')).toBe(there)
  expect(has('Marcador')).toBe(there)
  expect(has('Số liệu')).toBe(there)
  // The dev-only ?day= switch for the eggs.
  expect(output.some(({ code }) => /get\([`'"]day[`'"]\)/.test(code ?? ''))).toBe(there)
  vi.unstubAllEnvs()
}, 60_000)

test('a screenshot follows as a comment on the same issue', async () => {
  const call = github()
  expect(await (await send({ ...NOTE, shot: '/9j/4AAQ+A==' })).json()).toEqual({ number: 84, lost: false })
  expect(call.mock.calls[1]![0]).toBe('https://api.github.com/repos/gbantau/where-yat-pothole/issues/84/comments')
  expect(JSON.parse(call.mock.calls[1]![1].body).body).toBe('Screenshot (JPEG, base64):\n\n```\n/9j/4AAQ+A==\n```')
})

test('a screenshot that GitHub refuses still leaves the note, and says so', async () => {
  github().mockResolvedValueOnce(Response.json({ number: 84 }, { status: 201 })).mockResolvedValueOnce(Response.json({}, { status: 422 }))
  expect(await (await send({ ...NOTE, shot: '/9j/' })).json()).toEqual({ number: 84, lost: true })
})

test.each([['anything but a picture\'s letters', '```\n@someone'], ['more than a comment holds', 'A'.repeat(60_001)], ['not text', 7], ['not a JPEG', 'AAAA']])('nothing is filed when the screenshot is %s', async (_, shot) => {
  const call = github()
  expect((await send({ ...NOTE, shot })).status).toBe(400)
  expect(call).not.toHaveBeenCalled()
})
