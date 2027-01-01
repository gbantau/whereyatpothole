// The Easter eggs: small jokes about potholes that never touch a number.
import { SPOT, TILES, expect, test } from './site.ts'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'

const clean = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([])
}
const pins = (page: Page) => expect(page.locator('.map')).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
const drawn = async (page: Page) => (await page.locator('.map').getAttribute('data-drawn'))!

test('a wrong address says you fell in, and helps you climb out', async ({ page }) => {
  await page.goto('/nothing-here')
  await expect(page.getByRole('heading', { name: 'You fell in.' })).toBeVisible()
  await expect(page.getByRole('searchbox')).toBeVisible()
  await page.getByRole('link', { name: 'Climb out to the map' }).click()
  await page.waitForURL((url) => url.pathname === '/')
})

test('the king cake baby hides in one dot in season, and can be found by keyboard', async ({ page }) => {
  await page.clock.setFixedTime('2027-01-10T18:00:00Z')
  await page.goto('/')
  await expect(page.getByText('Find the baby.')).toBeVisible()
  await pins(page)
  const baby = page.getByRole('button', { name: 'King cake baby' })
  await expect(baby).toHaveCount(1)
  await baby.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText("You're buying the next king cake.")).toBeVisible()
  await expect(page.locator('.maplibregl-popup')).toHaveCount(1)
  await clean(page)
  // With the mouse, then back to the keyboard.
  await baby.click()
  await baby.click()
  await baby.click()
  await expect(page.locator('.maplibregl-popup')).toHaveCount(0)
  await baby.press('Enter')
  await expect(page.locator('.maplibregl-popup')).toHaveCount(1)
})

test('no baby out of season', async ({ page }) => {
  await page.goto('/')
  await pins(page)
  await expect(page.getByText('Find the baby.')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'King cake baby' })).toHaveCount(0)
})

test('on dev, a date in the address shows the eggs of that day', async ({ page }) => {
  await page.goto('/?day=2027-01-10')
  await expect(page.getByText('Find the baby.')).toBeVisible()
  await page.goto('/?day=2027-05-05')
  await expect(page.getByRole('heading', { name: 'Sinkhole de Mayo' })).toBeVisible()
})

test('the second line shows only the places Resolved this week, and stops when asked', async ({ page }) => {
  await page.goto('/')
  await pins(page)
  const before = await drawn(page)
  const sound = page.waitForResponse((response) => response.url().endsWith('.mp3'))
  await page.getByRole('button', { name: 'Second line' }).click()
  expect((await sound).ok()).toBe(true)
  await expect(page.getByText('Resolved locations: 1, December 17 to December 23.')).toBeInViewport()
  await expect(page.locator('.dancer')).toHaveCount(1)
  await expect(page.getByRole('link', { name: '2600 block of Nashville Ave' }).and(page.locator('.dancer'))).toBeVisible()
  // Their names and dates are in the list, map or no map.
  await expect(page.locator('a.row')).toHaveText([/2600 block of Nashville Ave.*Resolved December 18/s])
  await expect.poll(() => drawn(page)).toBe('2600 block of Nashville Ave')
  await clean(page)
  await page.getByRole('button', { name: 'Stop the band' }).click()
  await expect(page.locator('.dancer, .band')).toHaveCount(0)
  await expect.poll(() => drawn(page)).toBe(before)
})

test('your own Resolved report gets a band, and an open one does not', async ({ page }) => {
  await page.goto('/report/2026-1000014')
  const play = page.getByRole('button', { name: 'Play the band' })
  await play.click()
  await page.getByRole('button', { name: 'Stop the band' }).click()
  await expect(play).toBeVisible()
  await page.goto('/report/2026-1000001')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(play).toHaveCount(0)
  await page.goto('/spot/2600-block-of-nashville-ave')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(play).toHaveCount(0)
})

test('a pothole over a year old says how many Mardi Gras it has seen', async ({ page }) => {
  await page.goto('/spot/800-block-of-teche-st')
  await expect(page.getByText('This one has seen 2 Mardi Gras.')).toBeVisible()
  await page.goto(SPOT)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('Mardi Gras')).toHaveCount(0)
})

test('Sinkhole de Mayo comes on May 5 only', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('Happy Sinkhole de Mayo')).toHaveCount(0)
  await page.clock.setFixedTime('2027-05-05T18:00:00Z')
  await page.reload()
  await expect(page.getByText('Happy Sinkhole de Mayo')).toBeVisible()
  await clean(page)
})

test('"vroom" in the search box drives a car by and stays on the page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('searchbox').fill('Vroom')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByRole('img', { name: 'Vroom' })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/')
  await expect(page.getByRole('img', { name: 'Vroom' })).toHaveCount(0, { timeout: 10_000 })
})

test('the second line: a color button ends it, and Stop gives the keyboard back its place', async ({ page }) => {
  await page.goto('/')
  await pins(page)
  const band = page.getByRole('button', { name: 'Second line' })
  await band.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(band).toBeFocused()
  await page.keyboard.press('Enter')
  await page.locator('.dancer').focus()
  await page.keyboard.press('Escape')
  await expect(band).toBeFocused()
  await band.click()
  await page.getByRole('button', { name: /30\+ days/ }).click()
  await expect(page.locator('.dancer, .band')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /30\+ days/ })).toHaveAttribute('aria-pressed', 'false')
})

test('the baby stays clear of its dot, goes with it, and is not promised without a map', async ({ page }) => {
  await page.clock.setFixedTime('2027-01-10T18:00:00Z')
  await page.goto('/')
  await pins(page)
  const baby = page.getByRole('button', { name: 'King cake baby' })
  await expect(baby).toBeVisible()
  // A tap hides a color, and the baby's dot is one of these.
  for (const name of [/Waiting up to 30 days/, /30\+ days/, /1\+ year/]) await page.getByRole('button', { name }).click()
  await expect(baby).toBeHidden()
  await page.route(TILES, (route) => route.abort())
  await page.reload()
  await expect(page.getByText("The map didn't load")).toBeVisible()
  await expect(page.getByText('Find the baby.')).toBeHidden()
})
