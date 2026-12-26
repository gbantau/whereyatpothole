// Marcus: find my pothole.
import { SPOT, TILES, expect, test } from './site.ts'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!
const pins = async (page: Page) => {
  await expect(page.locator('.map')).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
  return (await page.locator('.map').getAttribute('data-pins'))!.split('|')
}
const rows = (page: Page) => page.locator('a.row strong').allTextContents()
/** In the made-up data: six places waiting since 2023 or later, longest first, and one resolved. */
const HOME = ['800 block of Teche St', '1500 block of Elysian Fields Ave', 'Napoleon Ave at S Saratoga St', '6000 block of Bullard Ave', '4000 block of Napoleon Ave', 'Louisiana Ave at St Charles Ave']
const FIXED = '2600 block of Nashville Ave'
const find = async (page: Page, query: string) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill(query)
  await page.getByRole('searchbox').press('Enter')
  // The front page has a list too, so wait until it is gone.
  await page.waitForURL('**/search#q=*')
}

test('search is the first thing on the screen', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('searchbox')).toBeInViewport({ ratio: 1 })
  expect((await box(page, 'input[type=search]')).y).toBeLessThan(300)
})

test('P1: "Napoleon", "napoleon ave" and "NAPOLEON AVENUE" find the same spots', async ({ page }) => {
  const found: string[][] = []
  for (const query of ['Napoleon', 'napoleon ave', 'NAPOLEON AVENUE']) {
    await find(page, query)
    await expect(page.locator('a.row').first()).toBeVisible()
    found.push(await rows(page))
  }
  expect(found[0]).toEqual(['Napoleon Ave at S Saratoga St', '4000 block of Napoleon Ave'])
  expect(found[1]).toEqual(found[0])
  expect(found[2]).toEqual(found[0])
})

test('P2: "Napolean" suggests Napoleon Ave', async ({ page }) => {
  await find(page, 'Napolean')
  await page.getByRole('link', { name: 'Napoleon Ave', exact: true }).click()
  await expect(page.locator('a.row')).toHaveCount(2)
})

test('P3: a street with no reports says so and offers the report button', async ({ page }) => {
  await find(page, 'Zimpel')
  await expect(page.getByRole('heading', { name: 'No reports here' })).toBeVisible()
  // Checked, never opened: it is the city's real form.
  await expect(page.locator('main').getByRole('link', { name: 'Report a pothole' })).toHaveAttribute('href', 'https://nola311.org/service-request')
})

test('E4: markup typed as a street is shown as plain text', async ({ page }) => {
  await find(page, '<img src=x onerror=alert(1)>')
  await expect(page.locator('main p').first()).toHaveText('Nothing for "<img src=x onerror=alert(1)>".')
  await expect(page.locator('img[src=x]')).toHaveCount(0)
})

test('"Near me" shows the closest spots and their map', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await page.goto('/')
  await page.getByRole('link', { name: 'Near me' }).click()
  await expect(page.locator('a.row').first()).toContainText('Napoleon Ave at S Saratoga St')
  expect(await pins(page)).toHaveLength((await rows(page)).length)
})

for (const [name, latitude] of [['refused', null], ['outside the city', 30.45]] as const) {
  test(`P4: location ${name} asks for a street`, async ({ page, context }) => {
    if (latitude) {
      await context.grantPermissions(['geolocation'])
      await context.setGeolocation({ latitude, longitude: -91.15 })
    } else {
      await page.addInitScript(() => {
        navigator.geolocation.getCurrentPosition = (_, refuse) => refuse!({} as GeolocationPositionError)
      })
    }
    await page.goto('/near')
    await expect(page.getByRole('heading', { name: 'No problem. Type your street.' })).toBeVisible()
    await expect(page.locator('main').getByRole('searchbox')).toBeVisible()
  })
}

test('home counts the places waiting, and its list shows the same ones', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '6 locations waiting' })).toBeVisible()
  await expect(page.getByRole('button', { name: '2 not on the map' })).toBeVisible()
  expect((await pins(page)).sort()).toEqual([...HOME.filter((place) => place !== '4000 block of Napoleon Ave'), FIXED].sort())
  await expect(page.getByRole('heading', { name: 'Waiting longest' })).toBeVisible()
  expect(await rows(page)).toEqual(HOME.slice(0, 5))
  // The heading counts only places waiting, so the button says why its number is bigger.
  await page.getByRole('button', { name: 'See all 7 (resolved: 1)' }).click()
  expect(await rows(page)).toEqual([...HOME, FIXED])
})

test('a color button shows only its color on the list and the map, and a second tap brings all back', async ({ page }) => {
  await page.goto('/')
  await pins(page)
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', new RegExp(FIXED))
  const fixed = page.getByRole('button', { name: 'Resolved, past year' })
  await fixed.click()
  await expect(fixed).toHaveAttribute('aria-pressed', 'true')
  // What the map really drew, not what it was asked to draw.
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', FIXED)
  expect(await rows(page)).toEqual([FIXED])
  await expect(page.getByRole('heading', { name: 'Waiting longest' })).toHaveCount(0)
  const fresh = page.getByRole('button', { name: 'New (2)' })
  await fresh.click()
  await expect(fixed).toHaveAttribute('aria-pressed', 'false')
  expect(await rows(page)).toEqual(HOME.slice(-2))
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', HOME.at(-1)!)
  await fresh.click()
  await expect(page.locator('.chips [aria-pressed=true]')).toHaveCount(0)
  expect(await rows(page)).toEqual(HOME.slice(0, 5))
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', [...HOME.filter((place) => place !== '4000 block of Napoleon Ave'), FIXED].sort().join('|'))
})

test('the color buttons say how many places each one shows', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.chips button')).toHaveText(['New (2)', '30+ days (3)', '1+ year (1)', 'Resolved, past year (1)'])
})

test('places the map cannot show open in a list, with their status and the city page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'not on the map' }).click()
  const list = page.getByRole('dialog')
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(list).toContainText('Location not listed')
  await expect(list).toContainText('Waiting 13 days')
  await expect(list.getByRole('link', { name: '2026-1000015' })).toHaveAttribute('href', /rid=1000015$/)
  expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(list).toBeHidden()
})

test('an empty search stays put', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Find it' }).click()
  await expect(page).toHaveURL(/\/$/)
})

test('home has the five areas, and leads to the Why page', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Areas' }).getByRole('link')).toHaveText(
    ['New Orleans East', 'Gentilly, Seventh Ward', 'Lakeview, Carrollton', 'Uptown, Central City', 'Algiers, French Quarter'])
  await page.getByRole('link', { name: 'Meet our potholes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'We decorate ours' })).toBeVisible()
})

test('P6: a place with an open and a fixed report shows both, counting from the open one', async ({ page }) => {
  await page.goto('/spot/6000-block-of-bullard-ave')
  await expect(page.getByRole('img', { name: '52 days waiting' })).toBeVisible()
  await expect(page.locator('.story strong')).toHaveText(['Reviewed', 'Resolved, December 16'])
  for (const [i, color] of ['mid', 'fix'].entries()) await expect(page.locator('.story .dot').nth(i)).toHaveClass(`dot ${color}`)
  await expect(page.locator('.story')).toContainText('Reported November 1 · 311 number 2026-1342799')
  // The city's own page, with its notes. Only checked here, never opened.
  await expect(page.locator('.story').getByRole('link', { name: '2026-1342799' })).toHaveAttribute('href', /^https:\/\/opcd\.quickbase\.com\/.*\?rid=1342799$/)
})

test('a place reported again after it was closed says so', async ({ page }) => {
  const report = { district: 'B', place: '100 block of Canal St', kind: 'block', lat: 29.95, lon: -90.07, detail: 'Resolved' }
  await page.route('**/data/reports.json', (route) => route.fulfill({ json: { schema: 1, asOf: '2026-12-23', reports: [
    { ...report, id: '2026-1000001', status: 'city_fixed', created: '2026-01-01', closed: '2026-02-01' },
    { ...report, id: '2026-1000002', status: 'open', created: '2026-12-13', closed: null },
  ] } }))
  await page.goto('/spot/100-block-of-canal-st')
  await expect(page.getByRole('img', { name: '10 days since it was reported again' })).toBeVisible()
})

test('a report from before 2023, or with no dash in its number, has no link to the city', async ({ page }) => {
  const report = { district: 'B', place: '100 block of Canal St', kind: 'block', lat: 29.95, lon: -90.07, detail: 'Resolved', status: 'open', closed: null }
  await page.route('**/data/reports.json', (route) => route.fulfill({ json: { schema: 1, asOf: '2026-12-23', reports: [
    { ...report, id: '2022-1000001', created: '2022-12-31' }, { ...report, id: '202600000001', created: '2026-01-01' }, { ...report, id: '2023-1000002', created: '2023-01-01' },
  ] } }))
  await page.goto('/spot/100-block-of-canal-st')
  await expect(page.locator('.story')).toContainText('2022-1000001')
  await expect(page.locator('.story').getByRole('link')).toHaveCount(1)
})

test('days to a fix leave out reports that closed before the last one was made', async ({ page }) => {
  const report = { district: 'B', place: '100 block of Canal St', kind: 'block', lat: 29.95, lon: -90.07, detail: 'Resolved' }
  await page.route('**/data/reports.json', (route) => route.fulfill({ json: { schema: 1, asOf: '2026-12-23', reports: [
    { ...report, id: '2026-1000001', status: 'city_fixed', created: '2026-01-01', closed: '2026-02-01' },
    { ...report, id: '2026-1000002', status: 'duplicate', created: '2026-03-01', closed: '2026-03-02' },
    // Made and resolved the same day, so it had ended too.
    { ...report, id: '2026-1000005', status: 'city_fixed', created: '2026-03-20', closed: '2026-03-20' },
    // Still open when the last one was made, so the wait began here.
    { ...report, id: '2026-1000004', status: 'duplicate', created: '2026-04-01', closed: '2026-05-02' },
    { ...report, id: '2026-1000003', status: 'city_fixed', created: '2026-05-01', closed: '2026-05-11' },
  ] } }))
  await page.goto('/spot/100-block-of-canal-st')
  await expect(page.locator('.card.fix')).toContainText('May 11, after 40 days')
})

test('a resolved place gives the date, how long it took, and a way to disagree', async ({ page }) => {
  await page.goto('/spot/2600-block-of-nashville-ave')
  await expect(page.locator('.card.fix')).toContainText('December 18, after 13 days')
  await expect(page.locator('.card.fix strong')).toHaveText('Resolved')
  await expect(page.getByRole('link', { name: 'Still broken? Report it' })).toBeVisible()
})

test("every place links to the city's planned street work, without saying it covers this pothole", async ({ page }) => {
  // One waiting and one resolved, neither on a dated project.
  for (const path of [SPOT, '/spot/2600-block-of-nashville-ave']) {
    await page.goto(path)
    // Only checked here, never opened.
    const planned = page.getByRole('link', { name: 'Planned street work' })
    await expect(planned).toHaveAttribute('href', 'https://nola.gov/icc/')
    await expect(planned.locator('..')).toContainText('It may not include this pothole.')
  }
})

test("a waiting place on a dated city project shows its name, phase and dates in the city's words", async ({ page }) => {
  for (const path of ['/spot/6000-block-of-bullard-ave', '/report/2026-1342799']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Street project here' })).toBeVisible()
    await expect(page.getByText('Bullard Smoothing (Made Up)').locator('..')).toContainText('Construction, June 5, 2025 to Jan-Mar 2027')
    const map = page.getByRole('link', { name: "See the city's map" })
    await expect(map).toHaveAttribute('href', 'https://nola.gov/icc/')
    await expect(map.locator('..')).toContainText("checked December 25, are for the whole project. It may not include this pothole")
  }
})

test('a place with only older reports is in no total, but search and its own page keep it and say why', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Reports made since 2023.')).toBeVisible()
  await page.goto('/area/d')
  await expect(page.locator('.stat').first()).toContainText('0waiting')
  await page.getByRole('searchbox').fill('Metropolitan')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('heading', { name: 'Not on this map' })).toBeVisible()
  await page.getByRole('link', { name: 'Search the whole city' }).click()
  await expect(page.locator('a.row')).toHaveCount(1)
  await find(page, 'Metropolitan')
  await page.locator('a.row').click()
  await expect(page.getByText('Our totals start with reports made in 2023.')).toBeVisible()
  await page.goto('/report/2019-900001')
  await expect(page.locator('.answer')).toContainText("It's still open.")
  await expect(page.locator('.answer')).not.toContainText('check back')
  await page.goto(SPOT)
  await expect(page.locator('.story')).toBeVisible()
  await expect(page.getByText('Our totals leave out')).toHaveCount(0)
})

test('a place dated 2019 never claims a number of days', async ({ page }) => {
  await page.goto('/spot/3900-block-of-metropolitan-st')
  await expect(page.locator('.wait')).toHaveText('Since 2019 or earlier')
  await expect(page.locator('main')).not.toContainText(/days|May/)
})

test('P7, P9: a street map centered on the place, and a tap shows its name and wait', async ({ page }) => {
  await page.goto(SPOT)
  await expect(page.getByRole('img', { name: '64 days waiting' })).toBeVisible()
  const shown = await pins(page)
  // Every current place with a location has one dot, and reports at one place share it.
  expect(shown.sort()).toEqual([...HOME.filter((place) => place !== '4000 block of Napoleon Ave'), FIXED].sort())
  const canvas = page.locator('.map canvas')
  await canvas.scrollIntoViewIfNeeded()
  const size = (await canvas.boundingBox())!
  await canvas.click({ position: { x: size.width / 2, y: size.height / 2 } })
  const popup = page.locator('.maplibregl-popup-content')
  await expect(popup.getByRole('link', { name: 'Napoleon Ave at S Saratoga St' })).toHaveAttribute('href', SPOT)
  await expect(popup).toContainText('Waiting 64 days')
})

test('dots do not wait for a slow street map', async ({ page }) => {
  // The map service answers, but no street ever arrives.
  await page.context().route('https://tiles.openfreemap.org/t/**', () => {})
  await page.goto(SPOT)
  await expect(page.locator('.map canvas')).toBeVisible()
  await expect(async () => {
    await page.locator('.map canvas').click()
    await expect(page.locator('.maplibregl-popup')).toContainText('Napoleon Ave at S Saratoga St', { timeout: 500 })
  }).toPass({ timeout: 15_000 })
})

test('P10: wait, map, story on a phone; map on the right when wide', async ({ page, viewport }) => {
  await page.goto(SPOT)
  await expect(page.locator('.wait')).toBeVisible()
  const [wait, story, map] = [await box(page, '.wait'), await box(page, '.story'), await box(page, '.map')]
  expect(story.y).toBeGreaterThan(wait.y + wait.height - 1)
  if (viewport!.width < 800) {
    expect(map.y).toBeGreaterThan(wait.y + wait.height - 1)
    expect(story.y).toBeGreaterThan(map.y + map.height - 1)
  }
  else expect(map.x).toBeGreaterThan(wait.x + wait.width - 1)
})

test('the map shows before any scrolling, and on a laptop it stays beside the panel', async ({ page, viewport }) => {
  const wide = viewport!.width >= 800
  // A laptop browser zoomed in, which is how the owner reads the site.
  if (wide) await page.setViewportSize({ width: 813, height: 597 })
  for (const path of ['/', SPOT, '/search#q=Napoleon', '/area/b']) {
    await page.goto(path)
    await expect(page.locator('.map')).toBeInViewport({ ratio: wide ? 0.95 : 0.4 })
    if (!wide) continue
    await page.evaluate(() => scrollTo(0, 200))
    await expect(page.locator('.map')).toBeInViewport({ ratio: 0.8 })
  }
})

test('the zoom buttons and map credits never cover a dot', async ({ page, context }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'New (2)' }).click()
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', HOME.at(-1)!)
  // The only gold on the map is the one new place, so look for it in a picture. Our pages don't allow this, an empty one does.
  const picture = (await page.locator('.map').screenshot()).toString('base64')
  const empty = await context.newPage()
  const gold = await empty.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const draw = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    draw.drawImage(image, 0, 0)
    const { data: colors } = draw.getImageData(0, 0, image.width, image.height)
    let count = 0
    for (let i = 0; i < colors.length; i += 4) if (colors[i]! > 220 && colors[i + 1]! > 160 && colors[i + 1]! < 205 && colors[i + 2]! < 100) count += 1
    return count
  }, picture)
  expect(gold).toBeGreaterThan(8)
})

test('a small laptop window with text at 200% still has a map, and room to say when it is blocked', async ({ page, viewport }) => {
  test.skip(viewport!.width < 800, 'The phone layout has no panel beside the map')
  await page.setViewportSize({ width: 864, height: 541 })
  for (const blocked of [false, true]) {
    if (blocked) await page.context().route(TILES, (route) => route.abort())
    for (const path of ['/', SPOT, '/area/b']) {
      await page.goto(path)
      await expect(page.locator(blocked ? '.map.off' : '.map[data-pins]')).toBeVisible({ timeout: 20_000 })
      await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
      expect((await box(page, '.map')).width).toBeGreaterThan(400)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    }
  }
})

test('the results list keeps its width beside the map on a small laptop or tablet', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await page.goto('/search#q=Napoleon')
  await expect(page.locator('.list')).toBeVisible()
  expect((await box(page, '.list')).width).toBeGreaterThan(380)
})

test('P11: a report with no location is in the list, marked "Not on the map"', async ({ page }) => {
  await find(page, 'Napoleon')
  await expect(page.locator('a.row', { hasText: '4000 block' })).toContainText('Not on the map')
  expect(await pins(page)).toEqual(['Napoleon Ave at S Saratoga St'])
  await page.goto('/spot/4000-block-of-napoleon-ave')
  await expect(page.locator('.map.off')).toHaveText('Not on the map')
})

test('a report made on the newest date says it is open', async ({ page }) => {
  await find(page, 'louisiana')
  await expect(page.locator('a.row')).toContainText('Waiting 0 days')
})

test('results with nowhere to pin say so instead of blaming the map', async ({ page }) => {
  await find(page, '4000 napoleon')
  await expect(page.locator('.map.off')).toHaveText('Not on the map')
})

test('"Near me" says when nothing is close', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 30.15, longitude: -89.75 })
  await page.goto('/near')
  await expect(page.getByText('Nothing waiting or recent within half a mile.')).toBeVisible()
})

test('P12: on the front page, search works before any data arrives', async ({ page }) => {
  await page.route('**/data/reports.json', () => {})
  await page.goto('/')
  await expect(page.getByText('Loading…')).toBeVisible()
  await page.getByRole('searchbox').fill('Napoleon')
  await page.getByRole('button', { name: 'Find it' }).click()
  await expect(page).toHaveURL(/search#q=Napoleon/)
})

test('P5: with the map blocked, the page says so and the list still works', async ({ page }) => {
  await page.context().route(TILES, (route) => route.abort())
  await find(page, 'Napoleon')
  await expect(page.getByText("The map didn't load. Everything else works.")).toBeVisible()
  await page.locator('a.row').first().click()
  await expect(page.getByRole('img', { name: '64 days waiting' })).toBeVisible()
})

test('P5: a browser that cannot draw the map says so too', async ({ page }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null))
  await page.goto(SPOT)
  await expect(page.getByText("The map didn't load. Everything else works.")).toBeVisible()
  await expect(page.getByRole('img', { name: '64 days waiting' })).toBeVisible()
})

for (const path of ['/', SPOT]) {
  test(`E7: ${path} without our data file says so and offers "Try again"`, async ({ page }) => {
    await page.route('**/data/*.json', (route) => route.abort())
    await page.goto(path)
    await expect(page.getByText("We can't load the reports right now.")).toBeVisible()
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(page.locator('main')).not.toContainText(/\b0\b/)
  })
}

test('E1: no sideways scroll, even with text at 200%', async ({ page }) => {
  for (const path of ['/', SPOT, '/search#q=Napoleon', '/area/b', '/scoreboard', '/why']) {
    await page.goto(path)
    await expect(page.locator('footer')).toBeVisible()
    await expect(page.locator('[role=status]').getByText('Loading')).toHaveCount(0)
    await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
})

test('E2: a street can be found by keyboard alone', async ({ page, browserName }) => {
  // WebKit on a Mac leaves links out of the Tab order unless Option is held.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  const tabTo = async (selector: string) => {
    // Twelve covers the top bar and the search, but not the map's own buttons and links: the list comes before those.
    for (let i = 0; i < 12 && !(await page.evaluate((s) => document.activeElement?.matches(s), selector)); i++)
      await page.keyboard.press(tab)
    await expect(page.locator(`${selector}:focus`)).toHaveCount(1)
  }
  await page.goto('/')
  await tabTo('input')
  await page.keyboard.type('Napoleon')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/search#q=*')
  await expect(page.locator('a.row').first()).toBeVisible()
  await pins(page)
  await tabTo('a.row')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('img', { name: '64 days waiting' })).toBeVisible()
})

test('E6: search is usable within 3 seconds on a slow phone connection', async ({ page }) => {
  // About 400 ms for every file.
  await page.route('http://localhost:8787/**', async (route) => {
    await new Promise((done) => setTimeout(done, 400))
    await route.continue()
  })
  const start = Date.now()
  await page.goto('/')
  await page.getByRole('searchbox').fill('Napoleon')
  expect(Date.now() - start).toBeLessThan(3000)
})

test('a block whose reports all closed years ago is found, with its whole story, and is in no total', async ({ page }) => {
  await find(page, '1300 Milan')
  await page.locator('a.row').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1300 block of Milan St')
  // Not from the 2020 report: it ended before the last one was made.
  await expect(page.locator('.card.fix')).toContainText('June 10, 2023, after 40 days')
  await expect(page.locator('.story strong')).toHaveText(['Closed', 'Referred to External Agency, May 20, 2021', 'Resolved, June 10, 2023'])
  await page.goto('/report/2020-900003')
  await expect(page.locator('.answer')).toContainText('Closed')
  await page.goto('/')
  await expect(page.locator('.chips button').last()).toHaveText('Resolved, past year (1)')
})

test('a street search lists the older places too, and counts them', async ({ page }) => {
  await page.goto('/search#q=Napoleon')
  await expect(page.locator('a.row').first()).toBeVisible()
  const before = await page.locator('a.row').count()
  await page.route('**/data/history.json', (route) => route.fulfill({ json: { schema: 1, asOf: '2026-12-23', reports: [
    { id: '2020-900009', district: 'B', place: '1900 block of Napoleon Ave', kind: 'block', lat: 29.93, lon: -90.1, status: 'city_fixed', detail: 'Resolved', created: '2020-05-01', closed: '2020-06-01' },
  ] } }))
  await page.reload()
  await expect(page.locator('a.row')).toHaveCount(before + 1)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(String(before + 1))
})

test('typing in the search box gets the older reports ready', async ({ page }) => {
  await page.goto('/')
  await Promise.all([page.waitForRequest('**/data/history.json'), page.getByRole('searchbox').focus()])
})

test('only search, a place and a 311 number load the older reports', async ({ page }) => {
  let loads = 0
  page.on('request', (request) => { loads += Number(request.url().endsWith('/history.json')) })
  for (const [path, more] of [['/', 0], ['/area/b', 0], ['/scoreboard', 0], ['/near', 0], ['/search#q=Napoleon', 1], ['/spot/800-block-of-teche-st', 1], ['/report/2026-1000013', 1]] as const) {
    // A change after the # alone would not load the page again.
    await page.goto('about:blank')
    loads = 0
    await page.goto(path)
    await expect(page.getByText('Loading…')).toHaveCount(0)
    expect([path, loads]).toEqual([path, more])
  }
})
