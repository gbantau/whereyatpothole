// Spanish and Vietnamese on the beta.
import AxeBuilder from '@axe-core/playwright'
import { expect, SPOT, test } from './site.ts'

const footer = (page: import('@playwright/test').Page, name: string) => page.locator('.languages').getByRole('link', { name })

test('each language has its own address, words and dates', async ({ page }) => {
  await page.goto('/es/scoreboard')
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.getByRole('heading', { name: 'Por distrito' })).toBeVisible()
  await expect(page.locator('footer')).toContainText('de diciembre')
  await page.goto(`/vi${SPOT}`)
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi')
  await expect(page.locator('footer')).toContainText('tháng 12')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})

test('the choice is remembered on the next page, and English switches it back', async ({ page }) => {
  await page.goto('/')
  await footer(page, 'Español').click()
  await expect(page).toHaveURL('/es/')
  await page.getByRole('link', { name: 'Marcador' }).first().click()
  await expect(page).toHaveURL('/es/scoreboard')
  await footer(page, 'English').click()
  await expect(page).toHaveURL('/en/scoreboard')
  await page.goto('/scoreboard')
  await expect(page).toHaveURL('/scoreboard')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('a search keeps its words when the language is added to the address', async ({ page }) => {
  await page.goto('/vi/')
  await page.goto('/search#q=napoleon')
  await expect(page).toHaveURL('/vi/search#q=napoleon')
  await expect(page.locator('main a.row').first()).toBeVisible()
})

test('a browser that blocks storage still reads the language in the address', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('blocked') } }))
  await page.goto('/es/about')
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  await expect(page.locator('.languages')).toBeVisible()
})

for (const code of ['es', 'vi']) test(`no page scrolls sideways in ${code}`, async ({ page }) => {
  for (const path of ['', 'scoreboard', 'about', 'area/c', 'near']) {
    await page.goto(`/${code}/${path}`)
    await expect(page.locator('.languages')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBe(0)
  }
})
