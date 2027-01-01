// Denise: find my report, and see how her side of town is doing.
import { expect, test } from './site.ts'

test('R1: a number finds its report, with or without the year or a #', async ({ page }) => {
  for (const query of ['2026-1342799', '1342799', '#2026-1342799', ' 2026 1342799 ', '900002']) {
    await page.goto('/')
    await page.getByRole('searchbox').fill(query)
    await page.getByRole('searchbox').press('Enter')
    await expect(page.locator('.track')).toContainText(query === '900002' ? '#900002' : '#1342799')
    await expect(page.locator('main')).toContainText(query === '900002' ? '800 block of Teche St' : '6000 block of Bullard Ave')
  }
})

test('a number pasted with labels and punctuation still finds its report', async ({ page }) => {
  for (const query of ['2026-1342799.', '2026–1342799', '2026/1342799', 'SR 1342799', '311 number 2026-1342799', 'Request #2026-1342799', 'No. 2026-1342799,', '311 # 2026-1342799', 'Request number: 2026-1342799', '311 2026-1342799']) {
    // Leave the page first. Changing only the part after # would check the last answer again.
    await page.goto('/')
    await page.goto(`/search#q=${encodeURIComponent(query)}`)
    await expect(page.locator('main')).toContainText('6000 block of Bullard Ave')
  }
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
    '0waiting0 on March 30', '1resolvedLast 90 days, up from 0', '1reportedLast 90 days, down from 2', '–typical days openNothing is waiting',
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
  await expect(page.getByText("Older reports aren't in this list.")).toHaveCount(0)
  // The totals follow the search.
  await expect(page.locator('.chips button')).toHaveText(['Waiting up to 30 days (1)', '30+ days (0)', '1+ year (0)', 'Resolved, past year (0)'])
  // So do the map and, on a phone, the screen: the answer sits below the map.
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', 'Louisiana Ave at St Charles Ave', { timeout: 20_000 })
  await expect(page.locator('a.row').first()).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'not on the map' }).click()
  await expect(page.getByRole('dialog')).toContainText('4000 block of Napoleon Ave')
  await page.getByRole('button', { name: 'Close' }).click()
  // A color button keeps the search.
  await page.getByRole('button', { name: 'Waiting up to 30 days' }).click()
  await expect(page.getByRole('heading', { name: 'Nothing in the colors showing' })).toBeVisible()
  await page.getByRole('button', { name: 'Waiting up to 30 days' }).click()
  await expect(page.locator('a.row strong')).toHaveText(['Louisiana Ave at St Charles Ave'])
  await expect(page.getByRole('link', { name: 'Search the whole city' })).toHaveCount(0)
  await find('Bullard')
  await expect(page.getByRole('heading', { name: 'Not on this map' })).toBeVisible()
  await expect(page.locator('a.row')).toHaveCount(0)
  await page.getByRole('button', { name: 'Waiting up to 30 days' }).click()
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
  await expect(page.locator('.track')).toContainText('#1342799')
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
