// Spanish and Vietnamese on the beta.
import AxeBuilder from '@axe-core/playwright'
import { expect, SPOT, test } from './site.ts'

const choose = async (page: import('@playwright/test').Page, name: string) => {
  await page.locator('.languages button').click()
  await page.locator('.languages').getByRole('link', { name }).click()
}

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
  await choose(page, 'Español')
  await expect(page).toHaveURL('/es/')
  await page.getByRole('link', { name: 'Marcador' }).first().click()
  await expect(page).toHaveURL('/es/scoreboard')
  await choose(page, 'English')
  await expect(page).toHaveURL('/en/scoreboard')
  // The choice is saved by the page's script, so wait for it to run before leaving.
  await expect(page.locator('.languages button')).toContainText('EN')
  await page.goto('/scoreboard')
  await expect(page).toHaveURL('/scoreboard')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

for (const path of ['/es/', `/es${SPOT}`, '/es/search#q=2024-900002', '/es/search#q=2026-9999999', '/es/spot/nowhere'])
  test(`no link in the top bar moves when the data arrives at ${path}`, async ({ page }) => {
    let arrive = () => {}
    const held = new Promise<void>((resolve) => { arrive = resolve })
    await page.route('**/data/*.json', async (route) => {
      await held
      await route.continue()
    })
    await page.goto(path)
    await page.evaluate(() => document.fonts.load('500 16px Outfit'))
    const bar = () => page.locator('header a:not(.btn, [lang]), header button').evaluateAll((all) =>
      all.map((on) => `${on.textContent} ${Math.round(on.getBoundingClientRect().x)}`))
    const before = await bar()
    arrive()
    await expect(page.locator('main a.row, .track, .place h1').first()).toBeVisible()
    expect(await bar()).toEqual(before)
    expect(before.join()).toContain('ES')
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
  await expect(page.locator('.languages button')).toBeVisible()
})

test('the menu says which language it is, works by keyboard and closes', async ({ page }) => {
  await page.goto('/')
  const button = page.getByLabel('EN, Language: English')
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.languages a')).toHaveText(['English', 'Español', 'Tiếng Việt'])
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('.languages ul')).toBeHidden()
  await expect(button).toBeFocused()
  await button.click()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
  await expect(page.locator('.languages ul')).toBeHidden()
  await button.click()
  await page.locator('footer').click()
  await expect(page.locator('.languages ul')).toBeHidden()
})

for (const code of ['en', 'es', 'vi']) test(`the top bar is one row and nothing scrolls sideways in ${code}`, async ({ page }) => {
  await page.goto(`/${code}/`)
  for (const width of [320, 360, 375, 390, 800, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of ['', 'scoreboard', 'about', 'area/c', 'near']) {
      await page.goto(`/${code}/${path}`)
      await expect(page.locator('.languages button')).toBeVisible()
      const [bar, sideways] = await page.evaluate(() => [document.querySelector('header')!.offsetHeight, document.documentElement.scrollWidth - document.documentElement.clientWidth])
      expect([path, width, bar < 70, sideways]).toEqual([path, width, true, 0])
    }
  }
})

test('the privacy answer says the device remembers a language', async ({ page }) => {
  for (const [code, words] of [['en', 'your device remembers it'], ['es', 'su dispositivo lo recuerda'], ['vi', 'sẽ ghi nhớ']]) {
    await page.goto(`/${code}/about`)
    await expect(page.locator('main')).toContainText(words!)
  }
})
