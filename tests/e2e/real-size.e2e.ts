// The front page and search with about as many reports as the real city data. Every one is made up here, in memory.
import { expect, test } from './site.ts'

const FIRST = ['Crawfish', 'Gumbo', 'Beignet', 'Sousaphone', 'Doubloon', 'Snowball', 'Parade', 'Muffuletta', 'Pelican', 'Praline', 'Roux', 'Trombone', 'Umbrella', 'Okra', 'Lagniappe', 'Streetcar', 'Satsuma', 'Magnolia', 'Zydeco', 'Bayou']
const LAST = ['Bend', 'Corner', 'Crossing', 'Dip', 'Garden', 'Grove', 'Heights', 'Hollow', 'Landing', 'Oaks', 'Park', 'Point', 'Ridge', 'Row', 'Run', 'Shell', 'Terrace', 'Trace', 'Walk', 'Way']
/** 5,815 places on 400 streets: first those waiting, then those marked fixed this year, then the rest. */
const PLACES = 5815
const WAITING = 2315
const FIXED = 1000
const place = (at: number) => `${Math.floor(at / 400) * 100 + 100} block of ${FIRST[at % 20]} ${LAST[Math.floor(at / 20) % 20]} St`
const day = (back: number) => new Date(Date.parse('2026-12-23') - back * 86_400_000).toISOString().slice(0, 10)

const reports = Array.from({ length: 7171 }, (_, i) => {
  const at = i % PLACES
  const waiting = at < WAITING
  return {
    id: `2026-${2000000 + i}`,
    district: 'ABCDE'[at % 5],
    place: place(at),
    kind: 'block',
    lat: 29.93 + (at % 83) / 1000,
    lon: -90.12 + (at % 97) / 800,
    status: waiting ? 'open' : at < WAITING + FIXED ? 'city_fixed' : 'closed_other',
    detail: waiting ? 'Pending' : at < WAITING + FIXED ? 'Resolved' : 'Closed',
    created: day(waiting ? (at * 7) % 1400 : 400 + (at % 1000)),
    closed: waiting ? null : day(at % 300),
  }
})

/** The older closed ones, at the same places. */
const history = Array.from({ length: 12_500 }, (_, i) => ({ ...reports[i % PLACES]!, id: `2021-${3000000 + i}`, status: 'closed_other', detail: 'Closed', created: day(1800), closed: day(1700) }))

test.beforeEach(async ({ page }) => {
  await page.route('**/data/history.json', (route) => route.fulfill({ json: { schema: 1, asOf: '2026-12-23', reports: history } }))
  await page.route('**/data/reports.json', (route) => route.fulfill({ json: { schema: 1, asOf: '2026-12-23', reports } }))
})

test('E10: with 7,171 reports, the full list shows every place and the map has a dot for each', async ({ page }) => {
  // Setting up a date format is slow, and doing it for every row once froze phones for seconds.
  await page.addInitScript(() => {
    const counts = { formats: 0 }
    Object.assign(window, { counts })
    const { DateTimeFormat } = Intl
    Intl.DateTimeFormat = new Proxy(DateTimeFormat, { construct: (target, args) => (counts.formats++, Reflect.construct(target, args)) })
    const { toLocaleDateString } = Date.prototype
    Date.prototype.toLocaleDateString = function (...args: []) { counts.formats++; return toLocaleDateString.apply(this, args) }
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'See all 3,315 (resolved: 1,000)' }).click()
  await expect(page.locator('a.row')).toHaveCount(WAITING + FIXED)
  expect(await page.evaluate(() => (window as unknown as { counts: { formats: number } }).counts.formats)).toBeLessThan(50)

  const map = page.locator('.map')
  await expect(map).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
  expect((await map.getAttribute('data-pins'))!.split('|')).toHaveLength(WAITING + FIXED)
  // One color, on the list and in what the map really drew.
  for (const name of [/^Waiting up to 30 days/, /^30\+ days/, /^1\+ year/]) await page.getByRole('button', { name }).click()
  await expect(page.getByRole('button', { name: 'See all 1,000' })).toBeVisible()
  const fixed = new Set(reports.filter(({ status }) => status === 'city_fixed').map((report) => report.place))
  await expect(async () => {
    const drawn = (await map.getAttribute('data-drawn'))!.split('|')
    expect(drawn.length).toBeGreaterThan(FIXED * 0.9)
    expect(drawn.filter((key) => !fixed.has(key))).toEqual([])
  }).toPass({ timeout: 20_000 })
})

test('E10: with 19,671 reports, search finds a block, a street, a misspelling and a 311 number', async ({ page }) => {
  test.slow() // four full front pages
  for (const [query, answer] of [
    ['312 crawfish bend', '312 crawfish bend: 1 location'],
    ['Crawfish', 'Crawfish: 291 locations'],
    ['Zimpel', "No reports here. Lucky you? If there's a hole, tell 311."],
    ['2026-2000000', '100 block of Crawfish Bend St'],
  ]) {
    await page.goto('/')
    // Time the search alone. The front page still drawing its map took up to a second of the limit on GitHub.
    await expect(page.locator('.map')).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
    await page.getByRole('searchbox').fill(query!)
    const start = Date.now()
    await page.getByRole('searchbox').press('Enter')
    await page.waitForURL('**/search#q=*')
    await expect(page.locator('main h1')).toHaveText(answer!)
    expect(Date.now() - start).toBeLessThan(3000)
  }
  // Some visitors search before the front page's map is drawn. That shares the phone with the map, so it gets 5 seconds.
  await page.goto('/')
  await page.getByRole('searchbox').fill('Sousafone Bend')
  const start = Date.now()
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('link', { name: 'Sousaphone Bend St' })).toBeVisible()
  expect(Date.now() - start).toBeLessThan(5000)
  // A whole email pasted by mistake once froze phones while we looked for a close match.
  await page.goto('/')
  await page.getByRole('searchbox').focus()
  await page.keyboard.insertText('pothole '.repeat(400))
  expect(await page.getByRole('searchbox').inputValue()).toHaveLength(100)
})
