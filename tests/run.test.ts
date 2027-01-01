import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Report, Row } from '../pipeline/clean.ts'
import { assertNothingPrivate, run } from '../pipeline/run.ts'
import { row, streets } from './city.ts'

let folder = ''
let printed = ''
const many = Array.from({ length: 25_000 }, (_, i) => streets[i % streets.length]!)
const city = (count: number, over: (i: number) => Row = () => ({})) =>
  Array.from({ length: count }, (_, i) => row({ service_request: `2026-${1000000 + i}`, ...over(i) }))
let projects: unknown = []
let waterBoard: unknown = {}
const reply = (rows: unknown, streetFile: unknown = many) =>
  vi.stubGlobal('fetch', async (url: URL) =>
    new Response(typeof rows === 'string' ? rows : JSON.stringify(url.pathname.includes('fdkj') ? streetFile : url.pathname.includes('u5mk') ? projects : url.hostname === 'maps.nola.gov' ? waterBoard : rows)),
  )
const read = (file: string) => JSON.parse(readFileSync(join(folder, file), 'utf8'))
const day = (today: string, accept = '') => run(folder, today, accept)

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'pothole-'))
  printed = ''
  projects = []
  waterBoard = {}
  for (const method of ['log', 'error'] as const)
    vi.spyOn(console, method).mockImplementation((...words) => void (printed += words.join(' ') + '\n'))
})
afterEach(() => vi.restoreAllMocks())

test('writes its files in the documented shape, one report per line', async () => {
  reply(city(200))
  expect(await day('2026-12-25')).toBe(true)
  expect(read('reports.json')).toMatchObject({ schema: 1, asOf: '2026-12-01', checkedAt: '2026-12-25' })
  expect(readFileSync(join(folder, 'reports.json'), 'utf8').split('\n').filter((line) => line.includes('"id"'))).toHaveLength(200)
  expect(read('summary.json').check.total).toBe(200)
})

test('the city is asked for open reports and for ones made or closed since 2020', async () => {
  reply(city(200))
  const asked = vi.spyOn(globalThis, 'fetch')
  await day('2026-12-25')
  const url = asked.mock.calls.map(([sent]) => sent as URL).find(({ pathname }) => pathname.includes('2jgv'))!
  expect(url.searchParams.get('$where')).toBe(
    "request_reason='Pothole' AND (request_status='Pending' OR date_created>='2020-01-01' OR case_close_date>='2020-01-01')")
})

// The real script in its own process, with a made-up city, because only there is the reason read.
test('the daily job accepts held numbers only when a reason is given, in a run of main', () => {
  const put = (name: string, value: unknown) => writeFileSync(join(folder, name), JSON.stringify(value))
  put('streets.json', many)
  writeFileSync(join(folder, 'city.mjs'), `import { readFileSync } from 'node:fs'
const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8')
globalThis.fetch = async (url) => new Response(url.pathname.includes('fdkj') ? read('streets.json')
  : url.pathname.includes('2jgv') ? read('rows.json') : '[]')`)
  mkdirSync(join(folder, 'public'))
  const job = (count: number, reason?: string, ref = 'refs/heads/main') => {
    put('rows.json', city(count))
    const { ACCEPT_REASON: _, GITHUB_REF: __, ...env } = process.env
    return spawnSync(process.execPath, ['--import', './city.mjs', join(process.cwd(), 'pipeline/run.ts')],
      { cwd: folder, env: { ...env, GITHUB_REF: ref, ...(reason && { ACCEPT_REASON: reason }) } }).status
  }
  expect([job(200), job(150)]).toEqual([0, 1])
  for (const ref of ['refs/heads/claude/old', 'refs/tags/live', 'refs/tags/main', '']) expect(job(150, 'City removed test rows', ref)).toBe(1)
  expect(job(150, 'City removed test rows')).toBe(0)
}, 30_000)

test('older closed reports go in their own file, and count in nothing', async () => {
  const closed = { request_status: 'Closed', status: 'Resolved' }
  reply(city(200, (i) => i < 3 ? { ...closed, date_created: '2020-05-01T09:00:00.000', case_close_date: '2020-06-01T09:00:00.000' }
    : i < 5 ? { ...closed, date_created: '2023-05-01T09:00:00.000', case_close_date: '2023-06-01T09:00:00.000' } : {}))
  expect(await day('2026-12-25')).toBe(true)
  expect(read('history.json').reports).toHaveLength(5)
  expect(read('reports.json').reports).toHaveLength(195)
  expect(read('summary.json').check.total).toBe(197)
})

test.each([
  ['empty', []],
  ['cut off', '[{"final_address":"PAT EXAMPLE 6012 BULL'],
  ['2% smaller', city(196)],
  ['full to the row limit', city(50_000)],
  ['not all potholes (D5)', city(200, (i) => (i === 7 ? { request_reason: 'Street Light' } : {}))],
])('D6: holds a feed that is %s, and keeps the old files', async (_, bad) => {
  reply(city(200))
  await day('2026-12-24')
  reply(bad)
  expect(await day('2026-12-25')).toBe(false)
  expect(read('summary.json').checkedAt).toBe('2026-12-24')
})

test('holds when the street file is short, or a status, area or missing-location count jumps', async () => {
  reply(city(400))
  await day('2026-12-24')
  reply(city(400), streets)
  expect(await day('2026-12-25')).toBe(false)
  for (const change of [{ request_status: 'Closed' }, { address_councildis: 'A' }, { final_address: 'PAT EXAMPLE', latitude: '0' }]) {
    reply(city(400, (i) => (i < 80 ? change : {})))
    expect(await day('2026-12-25')).toBe(false)
  }
  reply(city(400, (i) => (i < 15 ? { request_status: 'Closed', address_councildis: 'A', final_address: '?', latitude: '0' } : {})))
  expect(await day('2026-12-25')).toBe(true)
}, 20_000)

test('holds when the city drops a whole column, instead of publishing zeros', async () => {
  const closed = { request_status: 'Closed', status: 'Resolved', case_close_date: '2026-12-02T00:00:00.000' }
  reply(city(400, () => closed))
  expect(await day('2026-12-24')).toBe(true)
  reply(city(400, () => ({ ...closed, case_close_date: undefined })))
  expect(await day('2026-12-25')).toBe(false)
  reply(city(400, () => ({ ...closed, latitude: undefined })))
  expect(await day('2026-12-25')).toBe(false)
  reply(city(400, () => closed), many.map(({ fullnameabv }) => ({ fullnameabv })))
  expect(await day('2026-12-25')).toBe(false)
  expect(read('summary.json').checkedAt).toBe('2026-12-24')
})

test('a last file from before a count existed is held, and the owner can release it', async () => {
  reply(city(200))
  await day('2026-12-24')
  const old = read('summary.json')
  delete old.check.has
  writeFileSync(join(folder, 'summary.json'), JSON.stringify(old))
  expect(await day('2026-12-25')).toBe(false)
  expect(await day('2026-12-25', 'New count added')).toBe(true)
})

test('D7: the owner can accept a held update, and the reason is logged', async () => {
  reply(city(200))
  await day('2026-12-24')
  reply(city(150))
  expect(await day('2026-12-25', 'City removed test rows')).toBe(true)
  expect(printed).toContain('City removed test rows')
  expect(read('summary.json').check.total).toBe(150)
})

test.each([
  ['a row that is not a pothole (D5)', city(200, (i) => (i === 7 ? { request_reason: 'Street Light' } : {}))],
  ['a reply cut off at the row limit', city(50_000)],
  ['an empty reply', []],
])('accepting never lets through %s', async (_, bad) => {
  reply(bad)
  expect(await day('2026-12-25', 'please')).toBe(false)
  expect(readdirSync(folder)).toEqual([])
})

test('D10: New Year does not cause a hold, though the reports file shrinks', async () => {
  const closed = { request_status: 'Closed', status: 'Resolved', case_close_date: '2025-06-01T00:00:00.000' }
  reply(city(400, (i) => (i < 200 ? { ...closed, date_created: '2025-05-01T00:00:00.000' } : {})))
  expect(await day('2026-12-31')).toBe(true)
  expect(read('reports.json').reports).toHaveLength(400)
  expect(await day('2027-01-01')).toBe(true)
  expect(read('reports.json').reports).toHaveLength(200)
})

test.each([
  ['6000 block of Bullard Ave', true],
  ['First block of Bullard Ave', true],
  ['Bullard Ave at Curran Rd', true],
  [null, true],
  ['6012 Bullard Ave', false],
  ['6012 block of Bullard Ave', false],
  ['6000 block of Pat Example Bullard Ave', false],
  ['Bullard Ave at Pat Example', false],
])('the second privacy check: %s', (place, safe) => {
  const check = () => assertNothingPrivate([{ place } as Report], new Set(['Bullard Ave', 'Curran Rd']))
  if (safe) expect(check).not.toThrow()
  else expect(check).toThrow('1 places are not')
})

test('no address or unknown label ever reaches the log or the files', async () => {
  reply(city(200, (i) => (i < 5 ? { final_address: 'PAT EXAMPLE 6012 BULLARD AVE', status: 'Ask Pat Example' } : {})))
  await day('2026-12-25')
  reply('EXAMPLE') // Node's own error for this one quotes the whole reply.
  await day('2026-12-26')
  const files = readdirSync(folder).map((file) => readFileSync(join(folder, file), 'utf8'))
  expect(files).toHaveLength(3)
  expect([printed, ...files].join().toLowerCase()).not.toContain('example')
  expect(printed).toContain('5 rows have a label we do not know')
})

const project = { segmentid: '2500001', project_name: 'Made Up Smoothing (RR001 / RR002)', current_phase: 'Construction', startqtr: '06/05/2025', endqtr: 'Jan-Mar 2027' }

const withFarBlock = [...many, { ...streets[0], centerlineid: '2500101', fromleft: '7000', toleft: '7098', fromright: '7001', toright: '7099',
  the_geom: { coordinates: [[[-89.96, 30.05], [-89.96, 30.054]]] } }]

test('a waiting place on a dated city project gets it, by the street piece the city lists', async () => {
  // The same block of another street, and another block of the same street.
  projects = [project, { ...project, segmentid: '2500002', project_name: 'Another Street' }, { ...project, segmentid: '2500101', project_name: 'Another Block' }]
  reply(city(200), withFarBlock)
  expect(await day('2026-12-25')).toBe(true)
  expect(read('reports.json').projects).toEqual([
    { name: project.project_name, phase: 'Construction', start: '2025-06-05', end: 'Jan-Mar 2027', places: ['6000 block of Bullard Ave'] },
  ])
})

test.each([
  ['with no dates', { startqtr: 'TBD', endqtr: 'TBD' }],
  ['planned, but its end has passed', { current_phase: 'Planned', startqtr: 'Jul-Sep 2025', endqtr: 'Jul-Sep 2026' }],
  ['already complete', { current_phase: 'Complete' }],
  ['whose name holds a house number', { project_name: '6012 Bullard Ave driveway' }],
  ['whose name holds an email', { project_name: 'Ask pat@example.com' }],
])('a project %s is left out', async (_, over) => {
  projects = [{ ...project, ...over }]
  reply(city(200))
  expect(await day('2026-12-25')).toBe(true)
  expect(read('reports.json').projects).toEqual([])
})

test('a planned project whose quarter is not over yet still shows, and a fixed or older place gets none', async () => {
  projects = [{ ...project, current_phase: 'Planned', endqtr: 'Oct-Dec 2026' }]
  reply(city(200))
  await day('2026-12-31')
  expect(read('reports.json').projects).toHaveLength(1)
  for (const over of [{ request_status: 'Closed', status: 'Resolved' }, { date_created: '2022-12-01T09:00:00.000' }]) {
    reply(city(200, () => over))
    expect(await day('2026-12-31', 'test')).toBe(true)
    expect(read('reports.json').projects).toEqual([])
  }
})

test('a corner gets the projects on the street pieces that end there', async () => {
  // Curran Rd is the last street. Esplanade Ave ends here too, but isn't in the address. The far block isn't at this corner.
  projects = [project, ...['2500008', '2500002', '2500101'].map((segmentid) => ({ ...project, segmentid, project_name: `Piece ${segmentid}` }))]
  reply(city(200, () => ({ final_address: 'BULLARD AVE & CURRAN RD', latitude: '30.043', longitude: '-89.96' })), withFarBlock)
  await day('2026-12-25')
  expect(read('reports.json').projects).toMatchObject([
    { name: project.project_name, places: ['Bullard Ave at Curran Rd'] },
    { name: 'Piece 2500008', places: ['Bullard Ave at Curran Rd'] },
  ])
})

test('a broken project table does not stop the update, and its text is never printed', async () => {
  projects = { error: 'EXAMPLE' }
  reply(city(200))
  expect(await day('2026-12-25')).toBe(true)
  expect(read('reports.json').projects).toEqual([])
  expect(printed).toContain('Warning: Street projects: no usable reply from the city')
  expect(printed).not.toContain('EXAMPLE')
})

test('one project keeps every place it covers: a block, a first block, and a corner at the far end of a piece', async () => {
  const first = { ...streets[7], centerlineid: '2500102', fromleft: '2', toleft: '98', fromright: '1', toright: '99' }
  projects = ['2500001', '2500102', '2500005'].map((segmentid) => ({ ...project, segmentid }))
  const addresses = [{}, { final_address: '12 CURRAN RD' }, { final_address: 'N HENNESSEY ST & NAPOLEON AVE', latitude: '30.047', longitude: '-89.96' }]
  reply(city(200, (i) => addresses[i % 3]!), [...many, first])
  await day('2026-12-25')
  expect(read('reports.json').projects).toMatchObject([
    { name: project.project_name, places: ['6000 block of Bullard Ave', 'First block of Curran Rd', 'N Hennessey St at Napoleon Ave'] },
  ])
})

test("Public Works' list names the water board, and only its report numbers are asked for", async () => {
  waterBoard = { features: [{ attributes: { RequestID_311: '1000003', ResponseNotes: 'Pat Example, made up' } }], exceededTransferLimit: true }
  reply(city(200, (i) => (i < 5 ? { request_status: 'Closed', status: 'Referred to External Agency', case_close_date: '2026-12-02T00:00:00.000' } : {})))
  const asked = vi.spyOn(globalThis, 'fetch')
  expect(await day('2026-12-25')).toBe(true)
  expect(read('reports.json').reports.filter(({ agency }: Report) => agency).map(({ id }: Report) => id)).toEqual(['2026-1000003'])
  const url = asked.mock.calls.map(([sent]) => sent as URL).find(({ hostname }) => hostname === 'maps.nola.gov')!
  expect(url.searchParams.get('outFields')).toBe('RequestID_311')
  expect(printed).toContain('Sent to the water board: 1 numbers')
  expect(printed).toContain('cut off')
  expect(printed + readdirSync(folder).map((file) => readFileSync(join(folder, file), 'utf8')).join()).not.toContain('Pat Example')
})

test.each([['an error', { error: { message: 'Pat Example' } }], ['nonsense', { features: 'Pat Example' }], ['nothing', null]])(
  "%s from Public Works' list does not stop the update, and is never printed", async (_, bad) => {
    waterBoard = bad
    reply(city(200))
    expect(await day('2026-12-25')).toBe(true)
    expect(printed).toContain('Warning: no usable list of what went to the water board')
    expect(printed).not.toContain('Pat Example')
  })

test("Public Works' list being down does not stop the update", async () => {
  reply(city(200))
  const up = globalThis.fetch
  vi.stubGlobal('fetch', (url: URL) => (url.hostname === 'maps.nola.gov' ? Promise.reject(new Error('down')) : up(url)))
  expect(await day('2026-12-25')).toBe(true)
})
