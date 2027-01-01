import { expect, test } from './site.ts'

// Test browsers hide scrollbars. Computers with a mouse, such as many Windows ones, always show one on a long page.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

for (const path of ['/', '/area/b', '/scoreboard'])
  test(`the top bar on ${path} stays put when the city data arrives and the page needs a scrollbar`, async ({ page }) => {
    let arrive = () => {}
    const held = new Promise<void>((resolve) => (arrive = resolve))
    await page.route('**/data/*.json', async (route) => {
      await held
      await route.continue()
    })
    await page.goto(path)
    await page.evaluate(() => document.fonts.ready)
    const links = () => page.locator('header a').evaluateAll((all) => all.map((link) => link.getBoundingClientRect().x))
    const before = await links()
    arrive()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight > innerHeight)).toBe(true)
    expect(await links()).toEqual(before)
  })
