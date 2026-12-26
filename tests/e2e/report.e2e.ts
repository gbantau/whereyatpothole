// Denise: find my report, and see how her side of town is doing.
import { expect, test } from './site.ts'

test('R1: a number finds its report, with or without the year or a #', async ({ page }) => {
  for (const query of ['2026-1342799', '1342799', '#2026-1342799', ' 2026 1342799 ', '900002']) {
    await page.goto('/')
    await page.getByRole('searchbox').fill(query)
    await page.getByRole('searchbox').press('Enter')
    await expect(page.locator('.answer')).toContainText("We found it. It's still open.")
    await expect(page.locator('main')).toContainText(query === '900002' ? '800 block of Teche St' : '6000 block of Bullard Ave')
  }
})

for (const [id, answer, next] of [
  ['2026-1342799', "We found it. It's still open.", 'check back in a few days'],
  ['2026-1000006', 'Resolved', 'That spot still has an open report'],
  ['2026-1000007', 'Referred to External Agency', 'It was referred to someone else'],
  ['2026-1000013', 'Referred to Property Owner', 'Call 311'],
  ['2026-1000003', 'Duplicate Request', 'That spot still has an open report (64 days)'],
  ['2026-1000011', 'Duplicate', "we can't say if it's Resolved"],
  ['2026-1000008', 'Not Enough Information- Resubmittal Required', 'not as Resolved'],
  ['2026-1000010', 'Closed', 'not as Resolved'],
] as const) {
  test(`R2: ${id} gets one plain answer (${answer}) and a next step`, async ({ page }) => {
    await page.goto(`/report/${id}`)
    await expect(page.locator('.answer')).toContainText(id)
    await expect(page.locator('.answer')).toContainText(answer)
    // Once, not in both boxes.
    await expect(page.locator('main').getByText(next)).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.locator('.story')).toContainText(id)
  })
}

test('a closed report says so, even when its status word matches the open one there', async ({ page }) => {
  const report = { district: 'B', place: '100 block of Canal St', kind: 'block', lat: 29.95, lon: -90.07, detail: 'Pending' }
  await page.route('**/data/reports.json', (route) => route.fulfill({ json: { schema: 1, asOf: '2026-12-23', reports: [
    { ...report, id: '2026-1000001', status: 'closed_other', created: '2026-01-01', closed: '2026-02-01' },
    { ...report, id: '2026-1000002', status: 'open', created: '2026-03-01', closed: null },
  ] } }))
  await page.goto('/report/2026-1000001')
  await expect(page.locator('.answer')).toContainText('The report is closed, but not as Resolved.')
})

test('one answer, not two, when a place has two fixed reports', async ({ page }) => {
  const report = { district: 'B', place: '100 block of Canal St', kind: 'block', lat: 29.95, lon: -90.07, detail: 'Resolved', status: 'city_fixed' }
  await page.route('**/data/reports.json', (route) => route.fulfill({ json: { schema: 1, asOf: '2026-12-23', reports: [
    { ...report, id: '2026-1000001', created: '2026-01-01', closed: '2026-02-01' },
    { ...report, id: '2026-1000002', created: '2026-01-05', closed: '2026-03-01' },
  ] } }))
  await page.goto('/report/2026-1000001')
  await expect(page.getByText('Still broken? Report it')).toHaveCount(1)
  await expect(page.locator('.card.fix')).toContainText('March 1, after 55 days')
})

test('a number pasted with labels and punctuation still finds its report', async ({ page }) => {
  for (const query of ['2026-1342799.', '2026–1342799', '2026/1342799', 'SR 1342799', '311 number 2026-1342799', 'Request #2026-1342799', 'No. 2026-1342799,', '311 # 2026-1342799', 'Request number: 2026-1342799', '311 2026-1342799']) {
    await page.goto(`/search#q=${encodeURIComponent(query)}`)
    await expect(page.locator('main')).toContainText('6000 block of Bullard Ave')
  }
})

test('a property owner referral gets the right next step', async ({ page }) => {
  await page.goto('/report/2026-1000013')
  await expect(page.locator('main')).toContainText("referred to the property owner")
  await expect(page.locator('main')).not.toContainText('which agency')
})

test('R3: a number that does not exist lists the likely reasons and links to 311', async ({ page }) => {
  await page.goto('/search#q=2026-9999999')
  await expect(page.getByRole('heading', { level: 1, name: "We don't see that one yet" })).toBeVisible()
  await expect(page.locator('main li strong')).toHaveText(['Too new', 'Combined', 'Missing a location', 'Filed another way'])
  await expect(page.getByRole('link', { name: 'Check it with 311' })).toHaveAttribute('href', 'https://nola311.org/service-request-status')
  await expect(page.getByRole('link', { name: '504-539-3266' })).toHaveAttribute('href', 'tel:311')
})

const PLACES = {
  b: ['4000 block of Napoleon Ave', 'Louisiana Ave at St Charles Ave', 'Napoleon Ave at S Saratoga St'],
  e: ['6000 block of Bullard Ave'],
}

for (const [district, places] of Object.entries(PLACES)) {
  test(`P8: area ${district} maps every place it counts, and none from another district`, async ({ page }) => {
    await page.goto(`/area/${district}`)
    await expect(page.locator('.stat').first()).toHaveText(new RegExp(`^${places.length}waiting`))
    expect((await page.locator('a.row strong').allTextContents()).sort()).toEqual(places)
    await expect(page.locator('.map')).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
    const pinned = (await page.locator('.map').getAttribute('data-pins'))!.split('|')
    // The one place with no location is listed and marked, not pinned.
    expect(pinned.sort()).toEqual(places.filter((place) => place !== '4000 block of Napoleon Ave'))
  })
}

test('an area shows its four numbers against the time before', async ({ page }) => {
  await page.goto('/area/a')
  await expect(page.locator('.stat')).toHaveText([
    '0waiting0 when the goal began', '1resolvedLast 90 days, up from 0', '1reportedLast 90 days, down from 2', '0days, typical waitHalf have waited longer',
  ])
})

test('searching an area shows only its own streets, and says when there are none', async ({ page }) => {
  await page.goto('/area/b')
  const find = async (street: string) => {
    await page.getByRole('searchbox', { name: 'Street in this area' }).fill(street)
    await page.getByRole('button', { name: 'Find it' }).click()
  }
  await find('Louisiana')
  await expect(page.getByRole('heading', { name: 'Louisiana: 1 location' })).toBeVisible()
  await expect(page.locator('a.row')).toHaveCount(1)
  // The totals follow the search.
  await expect(page.locator('.chips button')).toHaveText(['New (1)', '30+ days (0)', '1+ year (0)', 'Resolved, past year (0)'])
  // So do the map and, on a phone, the screen: the answer sits below the map.
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', 'Louisiana Ave at St Charles Ave', { timeout: 20_000 })
  await expect(page.locator('a.row').first()).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'not on the map' }).click()
  await expect(page.getByRole('dialog')).toContainText('4000 block of Napoleon Ave')
  await page.getByRole('button', { name: 'Close' }).click()
  // A color button keeps the search.
  await page.getByRole('button', { name: 'Resolved' }).click()
  await expect(page.getByRole('heading', { name: 'Nothing in this color' })).toBeVisible()
  await page.getByRole('button', { name: 'New' }).click()
  await expect(page.locator('a.row strong')).toHaveText(['Louisiana Ave at St Charles Ave'])
  await expect(page.getByRole('link', { name: 'Search the whole city' })).toHaveCount(0)
  await find('Bullard')
  await expect(page.getByRole('heading', { name: 'Not on this map' })).toBeVisible()
  await expect(page.locator('a.row')).toHaveCount(0)
  await page.getByRole('button', { name: 'New' }).click()
  await page.getByRole('link', { name: 'Search the whole city' }).click()
  await expect(page.getByRole('heading', { name: 'Bullard: 1 location' })).toBeVisible()
  await page.goto('/area/b')
  await find('')
  await expect(page.locator('a.row')).toHaveCount(3)
})

test('a 311 number typed on an area page is looked up, and a list of only fixed places says so', async ({ page }) => {
  await page.goto('/area/a')
  await expect(page.getByRole('heading', { name: 'Resolved' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Waiting longest' })).toHaveCount(0)
  await page.getByRole('searchbox').fill('311 number 2026-1342799')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.locator('.answer')).toContainText('2026-1342799')
})

test('area page: numbers, map, list on a phone; map on the right when wide', async ({ page, viewport }) => {
  await page.goto('/area/b')
  await expect(page.locator('.stat').first()).toBeVisible()
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!
  const [stat, map, list] = [await box('.stat'), await box('.map'), await box('.list')]
  expect(list.y).toBeGreaterThan(stat.y + stat.height - 1)
  if (viewport!.width < 800) {
    expect(map.y).toBeGreaterThan(stat.y + stat.height - 1)
    expect(list.y).toBeGreaterThan(map.y + map.height - 1)
  } else expect(map.x).toBeGreaterThan(list.x + list.width - 1)
})
