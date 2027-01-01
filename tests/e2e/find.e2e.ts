// Marcus: find my pothole.
import { SPOT, TILES, expect, test } from './site.ts'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const sample = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8'))
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!
type Box = { x: number; y: number; width: number; height: number }
const pins = async (page: Page) => {
  await expect(page.locator('.map')).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
  return (await page.locator('.map').getAttribute('data-pins'))!.split('|')
}
const rows = (page: Page) => page.locator('a.row strong').allTextContents()
/** In the made-up data: six places waiting since 2023 or later, longest first, and one resolved. */
const HOME = ['800 block of Teche St', '1500 block of Elysian Fields Ave', 'Napoleon Ave at S Saratoga St', '6000 block of Bullard Ave', '4000 block of Napoleon Ave', 'Louisiana Ave at St Charles Ave']
const FIXED = '2600 block of Nashville Ave'
/** Nothing open, and the city sent them on in the past year. The first went to the water board. */
const SENT = ['100 block of N Hennessey St', '500 block of Canal St']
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
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  // A dot marks where you are, and a tap goes through it to a pothole underneath.
  const you = page.getByRole('img', { name: 'You are here' })
  await expect(you).toBeInViewport()
  await expect(you).toHaveCSS('pointer-events', 'none')
  // Small enough that a pothole right under your feet still shows its color around it.
  await expect(you).toHaveCSS('width', '16px')
})

test('"Near me": the dot follows you, and the map slides only if you would walk off it', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await page.goto('/near')
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  const you = page.getByRole('img', { name: 'You are here' })
  const spot = async () => (await you.boundingBox())!
  const start = await spot()
  // A short walk moves the dot and leaves the map where it was.
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0990 })
  await expect.poll(async () => (await spot()).x).toBeGreaterThan(start.x + 5)
  // The list re-sorts as you go, even while the map stays put.
  await context.setGeolocation({ latitude: 29.9254, longitude: -90.0942 })
  await expect(page.locator('a.row').first()).toContainText('Louisiana Ave at St Charles Ave')
  // A long one slides the map along, and the list is closest to where you are now.
  await context.setGeolocation({ latitude: 29.9361, longitude: -90.1119 })
  await expect(page.locator('a.row').first()).toContainText('2600 block of Nashville Ave')
  await expect(you).toBeInViewport()
  // Look somewhere else, and walking on does not pull the map back.
  await page.locator('.map canvas').focus()
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(400)
  }
  const away = await spot()
  await context.setGeolocation({ latitude: 29.9361, longitude: -90.1116 })
  await expect.poll(async () => (await spot()).x).toBeGreaterThan(away.x)
  expect((await spot()).x).toBeLessThan((await page.locator('.map').boundingBox())!.x)
  // Where you walk is never saved.
  expect(await page.evaluate(() => [history.state, localStorage.length, sessionStorage.length])).toEqual([null, 0, 0])
})

test('"Near me": zooming out adds places to the map and its list, closest first', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await page.goto('/near')
  const list = page.locator('a.row strong')
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  const before = await rows(page)
  expect(before.length).toBeLessThan(6)
  // The map holds every place the front page's map does, not only the closest few, and the ones sent elsewhere.
  expect((await pins(page)).sort()).toEqual([...HOME.filter((place) => place !== '4000 block of Napoleon Ave'), FIXED, ...SENT].sort())
  for (let i = 0; i < 6; i++) {
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await page.waitForTimeout(500)
  }
  await expect(list).toHaveCount(8)
  expect((await rows(page)).slice(0, before.length)).toEqual(before)
  await expect(page.getByText('8 on this map, closest to you first')).toBeVisible()
  const same = () => expect(async () => {
    expect((await page.locator('.map').getAttribute('data-drawn'))!.split('|').sort()).toEqual((await rows(page)).sort())
  }).toPass()
  await same()
  // The map stays north up, by keyboard too. Turned, its corners would count places nobody can see.
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(list).toHaveCount(7)
  await page.locator('.map canvas').focus()
  const flat = await rows(page)
  for (const key of ['Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowRight', 'Shift+ArrowUp', 'Shift+ArrowUp']) {
    await page.keyboard.press(key)
    await page.waitForTimeout(400)
  }
  expect(await rows(page)).toEqual(flat)
  await same()
  // Moved well south of every pothole, it says so.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(400)
  }
  await expect(page.getByText('Nothing waiting or recent here. Zoom out to see more.')).toBeVisible()
})

test('"Near me": a map that arrives late leaves the keyboard where it was', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  const { promise: late, resolve: arrive } = Promise.withResolvers<void>()
  await page.route('**/planet', async (route) => {
    await late
    await route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { tiles: ['https://tiles.openfreemap.org/t/{z}/{x}/{y}.pbf'], maxzoom: 14 } })
  })
  await page.goto('/near')
  const second = page.locator('a.row').nth(1)
  await second.focus()
  await expect(page.getByText('on this map')).toHaveCount(0)
  arrive()
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  await expect(second).toBeFocused()
})

for (const [name, latitude] of [['refused', null], ['outside the city', 30.45]] as const) {
  test(`P4: location ${name} asks for a street`, async ({ page, context }) => {
    if (latitude) {
      await context.grantPermissions(['geolocation'])
      await context.setGeolocation({ latitude, longitude: -91.15 })
    } else {
      await page.addInitScript(() => {
        navigator.geolocation.getCurrentPosition = (_, refuse) => void setTimeout(() => refuse!({} as GeolocationPositionError))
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

test('a tap on a color button hides that color from the list and the map, and a second tap brings it back', async ({ page }) => {
  await page.goto('/')
  await pins(page)
  const everyPin = [...HOME.filter((place) => place !== '4000 block of Napoleon Ave'), FIXED].sort().join('|')
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', everyPin)
  const fixed = page.getByRole('button', { name: 'Resolved, past year' })
  await expect(fixed).toHaveAttribute('aria-pressed', 'true')
  await fixed.click()
  await expect(fixed).toHaveAttribute('aria-pressed', 'false')
  // What the map really drew, not what it was asked to draw.
  await expect(page.locator('.map')).not.toHaveAttribute('data-drawn', new RegExp(FIXED))
  await expect(page.getByRole('button', { name: 'See all 6', exact: true })).toBeVisible()
  for (const name of ['30+ days (3)', '1+ year (1)']) await page.getByRole('button', { name }).click()
  expect(await rows(page)).toEqual(HOME.slice(-2))
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', HOME.at(-1)!)
  for (const name of ['30+ days (3)', '1+ year (1)', 'Resolved, past year (1)']) await page.getByRole('button', { name }).click()
  await expect(page.locator('.chips [aria-pressed=false]')).toHaveCount(0)
  expect(await rows(page)).toEqual(HOME.slice(0, 5))
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', everyPin)
})

test('the color buttons say how many places each one shows', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.chips button')).toHaveText(['Waiting up to 30 days (2)', '30+ days (3)', '1+ year (1)', 'Resolved, past year (1)'])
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

test('the five districts are buttons at the bottom of the map, and the one you are on is marked', async ({ page, viewport }) => {
  const wide = viewport!.width >= 800
  if (wide) await page.setViewportSize({ width: 813, height: 597 })
  const buttons = page.getByRole('navigation', { name: 'Areas' }).getByRole('link')
  for (const path of ['/', '/area/b']) {
    await page.goto(path)
    await pins(page)
    await expect(buttons).toHaveText(['District A Lakeview, Carrollton', 'District B Uptown, Central City', 'District C Algiers, French Quarter', 'District D Gentilly, Seventh Ward', 'District E New Orleans East'])
    await expect(async () => {
      const [areas, key, map] = [await box(page, '.areas'), await box(page, '.key'), await box(page, '.map')]
      const gap = areas.y - map.y - map.height
      if (wide) expect(areas.y + areas.height).toBeLessThan(map.y + map.height)
      else expect(gap).toBeGreaterThanOrEqual(0)
      expect(gap).toBeLessThan(20)
      // Together they leave at least two fifths of the map clear.
      if (wide) expect(areas.y - key.y - key.height).toBeGreaterThan(map.height * 0.4)
    }).toPass()
    await expect(page.locator('.areas [aria-current]')).toHaveCount(path === '/' ? 0 : 1)
  }
  await expect(page.locator('.areas [aria-current=page]')).toHaveText('District B Uptown, Central City')
  await buttons.nth(3).click()
  await expect(page).toHaveURL(/\/area\/d$/)
})

test('on a phone held sideways, the key and the district buttons leave the map alone', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('/search#q=Napoleon')
  await pins(page)
  // The list follows the key, with no gap.
  const [key, list] = [await box(page, '.key'), await box(page, '.list')]
  expect(list.y - key.y - key.height).toBeLessThan(20)
  for (const path of ['/', '/area/b']) {
    await page.goto(path)
    await pins(page)
    const map = await box(page, '.map')
    for (const part of ['.key', '.areas']) {
      const { x, width } = await box(page, part)
      expect(x + width).toBeLessThanOrEqual(map.x)
    }
  }
})

test('the page color fills a window taller than the page', async ({ page }) => {
  await page.goto('/nope')
  await expect(page.getByRole('searchbox')).toBeVisible()
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(244, 245, 241)')
})

test('home leads to the About page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Meet our potholes' }).click()
  await expect(page.getByRole('heading', { name: 'We decorate ours' })).toBeVisible()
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
  await page.goto(SPOT)
  await expect(page.locator('.track')).toBeVisible()
  await expect(page.getByText('Our totals start')).toHaveCount(0)
})

test('P7, P9: a street map centered on the place, and a tap shows its name and wait', async ({ page }) => {
  await page.goto(SPOT)
  await expect(page.getByRole('img', { name: '64 days with Public Works' })).toBeVisible()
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

test('P10: tracker, folds, map on a phone; map on the right when wide', async ({ page, viewport }) => {
  await page.goto(SPOT)
  await expect(page.locator('.track')).toBeVisible()
  // The page still moves while its fonts and older reports load, so measure until it settles.
  await expect(async () => {
    const [track, fold, map] = [await box(page, '.track'), await box(page, 'details'), await box(page, '.map')]
    expect(fold.y).toBeGreaterThan(track.y + track.height - 1)
    if (viewport!.width < 800) expect(map.y).toBeGreaterThan(fold.y + fold.height - 1)
    else expect(map.x).toBeGreaterThan(track.x + track.width - 1)
  }).toPass({ timeout: 10_000 })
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

test('every map has a key to its colors, in view with it, and it stays when the map is blocked', async ({ page, context, viewport }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  const waits = ['Waiting up to 30 days', '30+ days', '1+ year']
  await page.goto('/near')
  await expect(page.getByRole('group', { name: 'Show or hide by color' }).getByRole('button')).toHaveText([...waits, 'Resolved, past year', 'Sent elsewhere'])
  for (const path of [SPOT, '/search#q=Napoleon']) {
    await page.goto(path)
    await expect(page.getByRole('list', { name: 'What the colors mean' }).getByRole('listitem')).toHaveText([...waits, 'Resolved'])
  }
  // The smallest window with the map beside the panel, which is close to how the owner reads the site.
  if (viewport!.width >= 800) await page.setViewportSize({ width: 813, height: 597 })
  for (const path of ['/', '/area/b', '/near', SPOT]) {
    await page.goto(path)
    await pins(page)
    // Beside or on the map, never somewhere else on the page.
    await expect(async () => {
      const [key, map] = [await box(page, '.key'), await box(page, '.map')]
      expect(key.x).toBeGreaterThanOrEqual(map.x)
      if (viewport!.width < 800) expect(map.y - key.y - key.height).toBeLessThan(20)
      else expect(key.y).toBeGreaterThan(map.y)
      // Two rows of buttons at most, so it leaves the map room.
      expect(key.height).toBeLessThan(110)
    }).toPass()
  }
  await context.route(TILES, (route) => route.abort())
  await page.goto('/')
  await expect(page.getByText("The map didn't load.")).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: '1+ year (1)' }).click()
  await expect(page.locator('a.row .dot.old')).toHaveCount(0)
})

test('the key adds blue and gray only for a map that has them', async ({ page }) => {
  const key = page.locator('.key li')
  for (const [place, name] of [['500-block-of-canal-st', 'Sent elsewhere'], ['7700-block-of-earhart-blvd', 'Closed another way']]) {
    await page.goto(`/spot/${place}`)
    await expect(key).toHaveCount(5)
    await expect(key.last()).toHaveText(name!)
    // Light blue is "Sent elsewhere" only. Dark blue stays Scoreboard's "Closed another way".
    if (name === 'Sent elsewhere') for (const dot of ['.key li:last-child .dot', '.track .dot.sent'])
      await expect(page.locator(dot).first()).toHaveCSS('background-color', 'rgb(61, 143, 209)')
  }
  await page.goto('/search#q=Canal')
  await expect(page.locator('a.row .dot.sent').first()).toHaveCSS('background-color', 'rgb(61, 143, 209)')
})

test('a place page has a search box, to look for the next one', async ({ page }) => {
  await page.goto('/spot/nope')
  await expect(page.getByRole('heading', { name: 'No reports here' })).toBeVisible()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.goto(SPOT)
  await page.getByRole('searchbox').fill('Teche')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('heading', { name: 'Teche: 1 location' })).toBeVisible()
})

test('the zoom buttons, map credits, key and district buttons never cover a dot', async ({ page, context }) => {
  await page.goto('/')
  for (const name of ['30+ days (3)', '1+ year (1)', 'Resolved, past year (1)']) await page.getByRole('button', { name }).click()
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', HOME.at(-1)!)
  // The only gold on the map is the one new place, so look for it in a picture. Our pages don't allow this, an empty one does.
  const picture = (await page.locator('.map').screenshot({ mask: [page.locator('.key'), page.locator('.areas')] })).toString('base64')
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

test('a small laptop window with text at 200% still has a map, nothing on top of it, and room to say when it is blocked', async ({ page, viewport }) => {
  test.skip(viewport!.width < 800, 'The phone layout has no panel beside the map')
  await page.setViewportSize({ width: 864, height: 541 })
  for (const blocked of [false, true]) {
    if (blocked) await page.context().route(TILES, (route) => route.abort())
    for (const path of ['/', SPOT, '/area/b']) {
      await page.goto(path)
      await expect(page.locator(blocked ? '.map.off' : '.map[data-pins]')).toBeVisible({ timeout: 20_000 })
      await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
      const map = await box(page, '.map')
      expect(map.width).toBeGreaterThan(400)
      // Large text gets one column, so the key can't cover the map or its pop-ups. A blocked map on a place's page has no key.
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
      if (blocked) continue
      const key = await box(page, '.key')
      expect(key.y + key.height).toBeLessThanOrEqual(map.y)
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
  await expect(page.locator('.key')).toBeHidden()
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
  // The map stretches to hold both the closest potholes and you.
  await expect(page.getByRole('img', { name: 'You are here' })).toBeVisible({ timeout: 20_000 })
  const [dot, map] = await Promise.all([page.locator('.you').boundingBox(), page.locator('.map').boundingBox()])
  expect(dot!.x).toBeGreaterThanOrEqual(map!.x)
  expect(dot!.x + dot!.width).toBeLessThanOrEqual(map!.x + map!.width)
  expect(dot!.y).toBeGreaterThanOrEqual(map!.y)
  expect(dot!.y + dot!.height).toBeLessThanOrEqual(map!.y + map!.height)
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
  await expect(page.getByRole('img', { name: '64 days with Public Works' })).toBeVisible()
})

test('P5: a browser that cannot draw the map says so too', async ({ page }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null))
  await page.goto(SPOT)
  await expect(page.getByText("The map didn't load. Everything else works.")).toBeVisible()
  await expect(page.getByRole('img', { name: '64 days with Public Works' })).toBeVisible()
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
  for (const path of ['/', SPOT, '/search#q=Napoleon', '/area/b', '/scoreboard', '/about']) {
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
  await expect(page.getByRole('img', { name: '64 days with Public Works' })).toBeVisible()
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
  await expect(page.locator('.track li')).toHaveText(['ReportedMay 2023', 'Resolvedclosed Jun 2023'])
  await page.getByText('All 3 reports here').click()
  await expect(page.locator('details li')).toHaveText([/^Resolved, closed Jun\s2023/, /^Referred to External Agency, closed May\s2021/, /^Closed, no reason shown, reported Mar\s2020/])
  await page.goto('/report/2020-900003')
  await expect(page.locator('main')).toContainText('#900003: Closed, no reason shown. Nothing here is still open.')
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

const searchHere = async (page: Page, query: string) => {
  await page.getByRole('searchbox').fill(query)
  await page.getByRole('searchbox').press('Enter')
}

test('an area search starts with every color, and an empty box brings the whole list back', async ({ page }) => {
  await page.goto('/area/b')
  await expect(page.locator('a.row').first()).toBeVisible()
  const all = await rows(page)
  const old = page.getByRole('button', { name: '1+ year' })
  await searchHere(page, 'Napoleon')
  await old.click()
  await expect(old).toHaveAttribute('aria-pressed', 'false')
  await searchHere(page, 'Louisiana')
  await expect(page.getByRole('heading', { name: 'Louisiana: 1 location' })).toBeVisible()
  await expect(old).toHaveAttribute('aria-pressed', 'true')
  expect(await rows(page)).toEqual(['Louisiana Ave at St Charles Ave'])
  // What the X in the box does.
  await page.getByRole('searchbox').fill('')
  await expect(page.getByRole('heading', { name: 'Waiting longest' })).toBeVisible()
  expect(await rows(page)).toEqual(all)
})

test('P2: an area search suggests close spellings too', async ({ page }) => {
  await page.goto('/area/b')
  await searchHere(page, 'Napolean')
  await expect(page.getByText('Did you mean:')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Search the whole city' })).toBeVisible()
  await page.getByRole('link', { name: 'Napoleon Ave', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Napoleon Ave: 2 locations' })).toBeVisible()
  await page.goto('/area/b')
  await searchHere(page, 'Zimpel')
  await expect(page.getByRole('link', { name: 'Search the whole city' })).toBeVisible()
  await expect(page.getByText('Did you mean:')).toHaveCount(0)
})

test('"Waiting longest" says how many older reports it leaves out: the city\'s on the front page, its own on an area', async ({ page }) => {
  const [summary, data] = [sample('summary'), sample('reports')]
  const made = (id: string, district: string, created: string, status = 'open') => ({ ...data.reports[0], id, district, created, status })
  const old = [made('2022-1', 'B', '2022-12-31'), made('2021-2', 'B', '2021-05-01'), made('2021-3', 'E', '2021-05-01'), made('2021-4', 'B', '2021-05-01', 'city_fixed')]
  await page.route('**/data/summary.json', (route) => route.fulfill({ json: { ...summary, byReport: { ...summary.byReport, older: 761 } } }))
  await page.route('**/data/reports.json', (route) => route.fulfill({ json: { ...data, reports: [...data.reports, ...old] } }))
  const note = page.getByText("Older reports aren't in this list.")
  await page.goto('/')
  await expect(note).toHaveText("Older reports aren't in this list. The city still lists 761 as open.")
  // Only Resolved places showing is a different list.
  for (const color of ['Waiting up to 30 days', '30+ days', '1+ year']) await page.getByRole('button', { name: color }).click()
  await expect(note).toHaveCount(0)
  await page.goto('/area/b')
  await expect(note).toHaveText("Older reports aren't in this list. The city still lists 2 as open.")
  await searchHere(page, 'Louisiana')
  await expect(page.getByRole('heading', { name: 'Louisiana: 1 location' })).toBeVisible()
  await expect(note).toHaveCount(0)
  await page.goto('/es/area/b')
  await expect(page.getByText('La ciudad todavía tiene 2 abiertos.')).toBeVisible()
  // With none left out, it says nothing.
  await page.unroute('**/data/reports.json')
  await page.goto('/en/area/b')
  await expect(page.getByRole('heading', { name: 'Waiting longest' })).toBeVisible()
  await expect(note).toHaveCount(0)
})

test('an area with nothing waiting has no typical wait', async ({ page }) => {
  await page.goto('/area/d')
  await expect(page.locator('.stat').last()).toHaveText('–typical days openNothing is waiting')
  await page.goto('/area/b')
  await expect(page.locator('.stat').last()).toHaveText(/^\d+typical days openHalf these locations have waited longer$/)
})

test('a search address with no words asks for a street', async ({ page }) => {
  for (const path of ['/search', '/search#q=', '/search#q=%20', '/report/']) {
    await page.goto('about:blank')
    await page.goto(path)
    await expect(page.getByRole('heading', { name: 'Street or 311 number' })).toBeVisible()
    await expect(page.locator('main').getByRole('searchbox')).toBeVisible()
    await expect(page.getByText('Loading…')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText('Nothing for')
  }
})

test('going back from a place shows the map as it was left', async ({ page }) => {
  await page.goto('/')
  await pins(page)
  const drawn = async () => (await page.locator('.map').getAttribute('data-drawn'))!.split('|').filter(Boolean)
  const view = () => page.evaluate(() => history.state as { center: number[]; zoom: number })
  const [all, opening] = [await drawn(), await view()]
  await page.getByRole('button', { name: 'Zoom in' }).click()
  // One step in, and settled, with some of the dots but not all.
  await expect.poll(async () => (await view()).zoom).toBeGreaterThan(opening.zoom + 0.9)
  await expect.poll(async () => (await drawn()).length).toBeLessThan(all.length)
  const [left, there] = [await drawn(), await view()]
  expect(left.length).toBeGreaterThan(0)
  await page.locator('a.row').first().click()
  await expect(page.locator('.track')).toBeVisible()
  await page.goBack()
  await pins(page)
  expect(await drawn()).toEqual(left)
  expect(await view()).toEqual(there)
  // A fresh visit starts with the whole city.
  await page.goto('about:blank')
  await page.goto('/')
  await pins(page)
  expect(await drawn()).toEqual(all)
})

test('"Near me" keeps "See all" open when the window changes, and never saves where someone is', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  // Twelve more made-up places around the corner.
  await page.route('**/data/reports.json', async (route) => {
    const data = await (await route.fetch()).json()
    const one = data.reports.find(({ place }: { place: string }) => place === 'Napoleon Ave at S Saratoga St')
    const more = Array.from({ length: 12 }, (_, i) => ({ ...one, id: `2026-19000${10 + i}`, place: `${i + 1}00 block of Napoleon Ave`, lat: one.lat + i * 0.0003 }))
    await route.fulfill({ json: { ...data, reports: [...data.reports, ...more] } })
  })
  await page.goto('/near')
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  // The map opens on the closest ten.
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await page.waitForTimeout(500)
  await expect(page.locator('a.row')).toHaveCount(10)
  await page.getByRole('button', { name: /^See all/ }).click()
  const { width, height } = page.viewportSize()!
  await page.setViewportSize({ width: width - 40, height: height - 40 })
  await page.waitForTimeout(1000)
  expect(await page.locator('a.row').count()).toBeGreaterThan(10)
  // Even after a view with only a few places.
  for (const [name, size] of [['Zoom in', 'few'], ['Zoom out', 'many']] as const) {
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name }).click()
      await page.waitForTimeout(500)
    }
    if (size === 'few') await expect.poll(() => page.locator('a.row').count()).toBeLessThan(10)
    else await expect.poll(() => page.locator('a.row').count()).toBeGreaterThan(10)
  }
  await expect(page.getByRole('button', { name: /^See all/ })).toHaveCount(0)
  expect(await page.evaluate(() => history.state)).toBeNull()
})

test('a pop-up sits on top of the zoom buttons and the credits', async ({ page }) => {
  await page.goto(SPOT)
  await pins(page)
  await page.locator('.map canvas').click()
  await expect(page.locator('.maplibregl-popup')).toBeVisible()
  const layer = (selector: string) => page.locator(selector).first().evaluate((node) => Number(getComputedStyle(node).zIndex))
  for (const corner of ['.maplibregl-ctrl-top-right', '.maplibregl-ctrl-bottom-right'])
    expect(await layer('.maplibregl-popup')).toBeGreaterThan(await layer(corner))
})

test('text at 200% in a short, wide window keeps the credits and the zoom buttons in view', async ({ page, viewport }) => {
  test.skip(viewport!.width < 800, 'A phone is never this wide')
  await page.setViewportSize({ width: 1600, height: 450 })
  await page.goto('/')
  await pins(page)
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
  await expect(async () => {
    const [top, zoom, credits] = [await box(page, 'header'), await box(page, '.maplibregl-ctrl-zoom-in'), await box(page, '.maplibregl-ctrl-attrib')]
    expect(zoom.y).toBeGreaterThan(top.y + top.height)
    expect(credits.y + credits.height).toBeLessThanOrEqual(450)
  }).toPass()
})

test('a pop-up opens whole, clear of the edges and the color key, wherever its dot is', async ({ page }) => {
  await page.goto(SPOT)
  await pins(page)
  const canvas = page.locator('.map canvas')
  for (const [x, y] of [[0.04, 0.5], [0.96, 0.5], [0.5, 0.08], [0.5, 0.92]] as const) {
    await page.reload()
    await page.evaluate(() => history.replaceState(null, ''))
    await page.reload()
    await pins(page)
    await canvas.evaluate((map) => map.scrollIntoView({ block: 'center' }))
    // Drag the dot from the middle of the map to near one edge, then tap it there.
    const size = (await canvas.boundingBox())!
    const middle = [size.x + size.width / 2, size.y + size.height / 2] as const
    const to = [size.x + size.width * x, size.y + size.height * y] as const
    await page.mouse.move(...middle)
    await page.mouse.down()
    await page.mouse.move(...to, { steps: 10 })
    await page.waitForTimeout(300) // held still, so the map doesn't glide on
    await page.mouse.up()
    await page.mouse.click(...to)
    await expect(async () => {
      const [popup, map] = [await box(page, '.maplibregl-popup-content'), await box(page, '.map')]
      expect(popup.x).toBeGreaterThanOrEqual(map.x)
      expect(popup.y).toBeGreaterThanOrEqual(map.y)
      expect(popup.x + popup.width).toBeLessThanOrEqual(map.x + map.width - 50)
      expect(popup.y + popup.height).toBeLessThanOrEqual(map.y + map.height)
      const key = await page.locator('.key').first().boundingBox()
      if (key) expect(popup.y >= key.y + key.height || popup.x >= key.x + key.width || popup.y + popup.height <= key.y).toBe(true)
    }).toPass({ timeout: 5_000 })
  }
})

test('tapping a dot near the top of the screen moves only the map, and "Near me" keeps its list', async ({ page, context, viewport }) => {
  await context.grantPermissions(['geolocation'])
  // Beside the one place on Teche St, so the map opens with its dot in the middle.
  await context.setGeolocation({ latitude: 29.94655, longitude: -90.04911 })
  await page.goto('/near')
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  await pins(page)
  const canvas = page.locator('.map canvas')
  // On a phone, scroll until the top of the map is just below the top bar.
  if (viewport!.width < 800) await canvas.evaluate((map) => scrollBy(0, map.getBoundingClientRect().top - 70))
  const size = (await canvas.boundingBox())!
  const middle = [size.x + size.width / 2, size.y + size.height / 2] as const
  const to = [size.x + size.width * 0.8, size.y + 30] as const // clear of the color key
  await page.mouse.move(...middle)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 10 })
  await page.waitForTimeout(300) // held still, so the map doesn't glide on
  await page.mouse.up()
  await page.waitForTimeout(500)
  const scrolled = await page.evaluate(() => scrollY)
  // A new list would not carry this mark.
  await page.locator('a.row').first().evaluate((row) => row.setAttribute('data-same', ''))
  await page.mouse.click(...to)
  await expect(page.locator('.maplibregl-popup')).toBeVisible()
  await page.waitForTimeout(800)
  await expect(page.locator('a.row[data-same]')).toHaveCount(1)
  expect(await page.evaluate(() => scrollY)).toBe(scrolled)
})

test('"Near me" with the map blocked: a tap on a color filters the list and never speaks of a map', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await context.route(TILES, (route) => route.abort())
  await page.goto('/near')
  await expect(page.getByText("The map didn't load.")).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Waiting up to 30 days' }).click()
  await expect(page.locator('a.row .dot.new')).toHaveCount(0)
  await expect(page.getByText('on this map')).toHaveCount(0)
})

test('"Near me": a tap on a color hides it from the map and the list, also after the map moves', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await page.goto('/near')
  await pins(page)
  const map = page.locator('.map')
  const before = await page.locator('a.row').count()
  const fresh = page.getByRole('button', { name: 'Waiting up to 30 days' })
  const drawn = async () => (await map.getAttribute('data-drawn'))!
  const all = await drawn()
  await fresh.press('Enter')
  await expect(fresh).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('a.row .dot.new')).toHaveCount(0)
  await expect.poll(drawn).not.toBe(all)
  await fresh.press('Enter')
  await expect(page.locator('a.row')).toHaveCount(before)
  await expect.poll(drawn).toBe(all)
  // Moving the map keeps the color hidden.
  await fresh.press('Enter')
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await expect(page.locator('a.row .dot.new')).toHaveCount(0)
  await fresh.press('Enter')
  for (const button of await page.locator('.chips button').all()) await button.click()
  await expect(page.locator('a.row')).toHaveCount(0)
  await expect(page.getByText('Nothing in the colors showing')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})

test('"Near me" shows places the city sent elsewhere in the past year, with a button to hide them', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.97421, longitude: -90.09763 })
  await page.route('**/data/reports.json', async (route) => {
    const data = await (await route.fetch()).json()
    const sent = data.reports.find(({ id }: { id: string }) => id === '2026-1000007')
    // Too long ago, no closing date, and no place we can name.
    data.reports.push({ ...sent, id: '2025-1900001', place: '200 block of N Hennessey St', created: '2025-01-02', closed: '2025-12-23' },
      { ...sent, id: '2026-1900002', place: '300 block of N Hennessey St', closed: null }, { ...sent, id: '2026-1900003', place: null })
    await route.fulfill({ json: data })
  })
  await page.goto('/near')
  const sent = page.getByRole('button', { name: 'Sent elsewhere' })
  const row = page.locator('a.row').first()
  await expect(row).toHaveText('100 block of N Hennessey StSent to the water board September 20')
  await expect(row.locator('.dot')).toHaveCSS('background-color', 'rgb(61, 143, 209)')
  expect((await pins(page)).filter((place) => /Hennessey|Canal|1900003/.test(place)).sort()).toEqual(SENT)
  const map = page.locator('.map')
  await expect(map).toHaveAttribute('data-drawn', /Hennessey/)
  await sent.press('Enter')
  await expect(sent).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('a.row .dot.sent')).toHaveCount(0)
  await expect(map).not.toHaveAttribute('data-drawn', /Hennessey/)
  await sent.press('Enter')
  await expect(row).toContainText('Hennessey')
  await expect(map).toHaveAttribute('data-drawn', /Hennessey/)
  // Any other agency keeps the city's own words.
  await page.goto('/search#q=Canal')
  await expect(page.locator('a.row').first()).toHaveText('500 block of Canal StReferred to Property Owner June 9')
})

test('"Near me" with the map blocked: the list still sorts from where you have walked to', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await context.route(TILES, (route) => route.abort())
  await page.goto('/near')
  const first = page.locator('a.row').first()
  await expect(page.getByText("The map didn't load.")).toBeVisible({ timeout: 20_000 })
  await expect(first).toContainText('Napoleon Ave at S Saratoga St')
  await context.setGeolocation({ latitude: 29.9361, longitude: -90.1119 })
  await expect(first).toContainText('2600 block of Nashville Ave')
})

test('"Near me": a focused place that leaves the list hands the keyboard to another in it', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await page.goto('/near')
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  await page.locator('a.row').first().focus()
  await context.setGeolocation({ latitude: 29.9361, longitude: -90.1119 })
  await expect(page.locator('a.row').first()).toContainText('2600 block of Nashville Ave')
  await expect(page.locator('a.row:focus')).toHaveCount(1)
})

test('"Near me": a tap on a color closes the open box of a dot', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  // Right on the one place on Teche St, so its dot is in the middle of the map.
  await context.setGeolocation({ latitude: 29.94655, longitude: -90.04911 })
  await page.goto('/near')
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  await pins(page)
  const canvas = page.locator('.map canvas')
  await canvas.scrollIntoViewIfNeeded()
  const popup = page.locator('.maplibregl-popup')
  await expect(async () => {
    await canvas.click({ position: { x: (await canvas.boundingBox())!.width / 2, y: (await canvas.boundingBox())!.height / 2 } })
    await expect(popup).toContainText('800 block of Teche St', { timeout: 500 })
  }).toPass()
  await page.getByRole('button', { name: 'Waiting up to 30 days' }).press('Enter')
  await expect(popup).toHaveCount(0)
})

test('"Near me": a focused "See all" keeps the keyboard when the list re-sorts', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await page.route('**/data/reports.json', async (route) => {
    const data = await (await route.fetch()).json()
    const [one] = data.reports.filter((report: { status: string; place: string | null }) => report.status === 'open' && report.place)
    // Enough places beside you to need the button.
    data.reports.push(...Array.from({ length: 12 }, (_, i) => ({ ...one, id: `2026-90000${10 + i}`, place: `${i + 1}00 block of Teche St`, lat: 29.9286 + i / 1e4, lon: -90.0995, created: '2026-12-01' })))
    await route.fulfill({ json: data })
  })
  await page.goto('/near')
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom out' }).click()
  const all = page.getByRole('button', { name: /^See all/ })
  await all.focus()
  const first = await page.locator('a.row strong').first().textContent()
  await context.setGeolocation({ latitude: 29.9297, longitude: -90.0995 })
  await expect(page.locator('a.row strong').first()).not.toHaveText(first!)
  await expect(all).toBeFocused()
})

test('"Near me": the half-mile sentence goes away once you walk within half a mile', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 30.02, longitude: -89.95 })
  await page.goto('/near')
  const far = page.getByText('Nothing waiting or recent within half a mile.')
  await expect(page.getByText('on this map')).toBeVisible({ timeout: 20_000 })
  await expect(far).toBeVisible()
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await expect(far).toBeHidden()
})

test('"Near me" with the map blocked: every color hidden says so, and a short list grows as you walk', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  // Beside the one place on Teche St, so the list opens with it alone.
  await context.setGeolocation({ latitude: 29.94655, longitude: -90.04911 })
  await context.route(TILES, (route) => route.abort())
  await page.goto('/near')
  await expect(page.getByText("The map didn't load.")).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('a.row')).toHaveCount(1)
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await expect(page.locator('a.row')).toHaveCount(5)
  for (const button of await page.locator('.chips button').all()) await button.click()
  await expect(page.getByText('Nothing in the colors showing')).toBeVisible()
})

test('"Near me": when the whole list empties under the keyboard, the message takes it', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 29.9286, longitude: -90.0995 })
  await page.goto('/near')
  await expect(page.getByText('on this map, closest to you first')).toBeVisible({ timeout: 20_000 })
  await page.locator('a.row').first().focus()
  await context.setGeolocation({ latitude: 30.12, longitude: -89.8 })
  await expect(page.getByText('Nothing waiting or recent here. Zoom out to see more.')).toBeFocused()
})

test('with the old-data notice up, the front page map opens with no dot under the district buttons', async ({ page, viewport }) => {
  test.skip(viewport!.width < 800, 'On a phone the buttons sit under the map, not on it.')
  await page.clock.setFixedTime('2027-01-05T18:00:00Z')
  await page.goto('/')
  await expect(page.getByText('Our newest city data is from')).toBeVisible()
  await pins(page)
  const under = await page.locator('.areas').evaluate((bar: HTMLElement) => {
    bar.style.visibility = 'hidden'
    const { x, y, width, height } = bar.getBoundingClientRect()
    return { x, y: y - 8, width, height: height + 8 }
  })
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', /./)
  const withDots = await page.screenshot({ clip: under })
  for (const button of await page.locator('.chips button').all()) await button.click()
  await expect(page.locator('.map')).toHaveAttribute('data-drawn', '')
  expect(withDots.equals(await page.screenshot({ clip: under }))).toBe(true)
})

test("on a short phone, an area's map still opens on its places", async ({ page, viewport }) => {
  test.skip(viewport!.width >= 800, 'Only a phone has its map below the window.')
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/area/b')
  await pins(page)
  // The view is kept with the page. Zoom 0 is the whole world.
  await expect.poll(() => page.evaluate(() => history.state?.zoom)).toBeGreaterThan(10)
})

test('"Near me" and "Second line" sit on the map, clear of its key and zoom buttons, and stay when it is blocked', async ({ page, context, viewport }) => {
  const names = [page.getByRole('link', { name: 'Near me' }), page.getByRole('button', { name: 'Second line' })]
  const apart = (a: Box, b: Box) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
  for (const size of viewport!.width < 800 ? [viewport!, { width: 320, height: 640 }] : [viewport!, { width: 813, height: 597 }]) {
    await page.setViewportSize(size)
    await page.goto('/')
    await pins(page)
    await expect(async () => {
      const map = await box(page, '.map')
      for (const name of names) {
        const on = (await name.boundingBox())!
        expect(on.x).toBeGreaterThanOrEqual(map.x)
        expect(on.y).toBeGreaterThanOrEqual(map.y)
        expect(on.y + on.height).toBeLessThan(map.y + map.height / 2)
        for (const other of ['.key', '.maplibregl-ctrl-group']) expect(apart(on, await box(page, other))).toBe(true)
      }
    }).toPass()
    // The map right beside the last button still takes a tap or a drag.
    const [map, last] = [await box(page, '.map'), (await names[1]!.boundingBox())!]
    const beside = { x: last.x + last.width + 12, y: last.y + last.height / 2 }
    if (beside.x < map.x + map.width - 60) expect(await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)!.closest('.map'), beside)).toBe(true)
    // Nothing lies over them, so a tap lands.
    for (const name of names) await name.click({ trial: true })
  }
  await context.route(TILES, (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('.map.off')).toBeVisible({ timeout: 20_000 })
  for (const name of names) {
    await expect(name).toBeVisible()
    expect(apart((await name.boundingBox())!, await box(page, '.map'))).toBe(true)
    await name.click({ trial: true })
  }
})
