import AxeBuilder from '@axe-core/playwright'
import type { Locator } from '@playwright/test'
import { globSync, readFileSync } from 'node:fs'
import { SPOT, expect, test } from './site.ts'

const PAGES = ['/', SPOT, '/search#q=Napoleon', '/near', '/search#q=2026-9999999', '/report/2026-1342799', '/area/b', '/scoreboard', '/about', '/nothing-here']
/** A place's next step replaces the top bar's report button. */
const isPlace = (path: string) => [SPOT, '/search#q=2026-9999999', '/report/2026-1342799'].includes(path)
// From the security plan, not public/_headers, so loosening a rule means changing both on purpose.
const HEADERS = [...readFileSync('docs/security.md', 'utf8').matchAll(/^ {2}([\w-]+): (.+)$/gm)]

for (const path of PAGES) {
  test(`E5: ${path} sends every security header and breaks none of them`, async ({ page }) => {
    const errors: string[] = []
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    page.on('pageerror', (error) => errors.push(error.message))
    const response = await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // Let the map finish, so its worker and pictures are checked too.
    if (await page.locator('.map').count()) await expect(page.locator('.map')).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
    expect(HEADERS).toHaveLength(5)
    for (const [, name, value] of HEADERS) expect(response!.headers()[name!.toLowerCase()]).toBe(value)
    expect(errors).toEqual([])
  })

  test(`E2: ${path} has no serious accessibility issues and says it is independent`, async ({ page }) => {
    await page.goto(path)
    await expect(page.locator('footer', { hasText: 'Not connected to the City of New Orleans' })).toBeVisible()
    const follow = page.locator('footer').getByRole('link', { name: 'Instagram' })
    await expect(follow).toHaveAttribute('href', 'https://www.instagram.com/whereyatpothole/')
    await expect(follow).toHaveAttribute('rel', 'noopener')
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([])
  })

  test(`E9: ${path} keeps "Report a pothole" in view, except on a place's page or a number looked up, and every outside link opens a new tab and says so`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('link', { name: "Source: the city's 311 data" }).last()).toBeVisible()
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    const report = page.locator('header a', { hasText: 'Report a pothole' })
    if (isPlace(path)) await expect(report).toBeHidden()
    else await expect(report).toBeInViewport({ ratio: 1 })
    // Checked, never opened: it is the city's real form.
    await expect(report).toHaveAttribute('href', 'https://nola311.org/service-request')
    if (await page.locator('.map').count()) await expect(page.locator('.map')).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
    const links = await page.locator('a[href^="http"]').evaluateAll((all) =>
      all.map((a) => [a.getAttribute('target'), a.getAttribute('rel'), a.textContent!.includes('opens in a new tab')]))
    expect(links.length).toBeGreaterThan(1)
    for (const link of links) expect(link).toEqual(['_blank', 'noopener', true])
  })
}

test('E11: every page and its map work without the newest browser features', async ({ page }) => {
  // The oldest phones we support, on iOS 15.4 and Chrome 106, have none of these.
  await page.addInitScript(() => {
    const missing: [object, string[]][] = [
      [Map, ['groupBy']], [Object, ['groupBy']], [Promise, ['withResolvers', 'try']], [AbortSignal, ['timeout', 'any']], [Array, ['fromAsync']],
      [Array.prototype, ['toSorted', 'toReversed', 'toSpliced', 'with']], [Set.prototype, ['union', 'intersection', 'difference']],
    ]
    for (const [owner, names] of missing) for (const name of names) Reflect.deleteProperty(owner, name)
  })
  test.slow()
  for (const path of PAGES) {
    await page.goto('about:blank')
    await page.goto(path)
    expect(await page.evaluate(() => 'groupBy' in Map || 'timeout' in AbortSignal || 'toSorted' in Array.prototype)).toBe(false)
    await expect(page.locator('footer')).toContainText('December 23')
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
    if (await page.locator('.map').count()) await expect(page.locator('.map')).toHaveAttribute('data-pins', /./, { timeout: 20_000 })
  }
})

test('E11: the top bar uses no unit that iOS 15 would drop', () => {
  expect(readFileSync('src/style.css', 'utf8').match(/^\.top .*\dcq[a-z]+.*$/gm)).toBeNull()
})

test('E11: the built files hold no code an older phone would refuse to read', () => {
  const files = globSync('dist/assets/*.{js,mjs}')
  expect(files.join()).toMatch(/worker/)
  // Safari before 16.4 can't read a class's static block, and stops at the first one.
  expect(files.filter((file) => /\bstatic\s*\{/.test(readFileSync(file, 'utf8')))).toEqual([])
})

test('E3: data more than 5 days old gets a dated notice on every page', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-28T18:00:00Z')
  await page.goto(SPOT)
  await expect(page.locator('.track')).toBeVisible()
  await expect(page.locator('.notice')).toHaveCount(0)
  await page.clock.setFixedTime('2026-12-29T18:00:00Z')
  for (const path of PAGES) {
    // Between two searches only the part after # changes, so start from an empty page.
    await page.goto('about:blank')
    await page.goto(path)
    await expect(page.locator('.notice')).toContainText('December 23')
  }
})

test('the top bar sits in the same place on every page that has all of it', async ({ page }) => {
  const spots = new Set<string>()
  for (const path of PAGES.filter((path) => !isPlace(path))) {
    await page.goto(path)
    await expect(page.locator('footer')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    spots.add(await page.locator('header a:not(.languages a)').evaluateAll((links) =>
      links.map((a) => [a.textContent, ...[a.getBoundingClientRect()].flatMap(({ x, y, width }) => [x, y, width].map(Math.round))].join(' ')).join(', ')))
  }
  expect([...spots]).toHaveLength(1)
})

test('the top bar fits on one line where the map moves beside the details, scrollbar and all', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 })
  await page.goto('/scoreboard')
  await expect(page.locator('footer')).toBeVisible()
  // The test browser hides scrollbars. On Windows one takes about 15px.
  await page.evaluate(() => (document.body.style.paddingRight = '16px'))
  // The map is sized for a bar this tall.
  await expect(page.locator('.logo .tiles')).toBeVisible()
  expect((await page.locator('.top').boundingBox())!.height).toBe(52)
})

for (const width of [360, 375])
  test(`the top bar is one row on a ${width}px phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 667 })
    await page.goto('/about')
    // Measured in the site's own font. The stand-in shown while it loads is wider.
    await page.evaluate(() => document.fonts.load('500 16px Outfit'))
    // A failure says what was measured, because text is a little wider in some browsers.
    const sizes = await page.evaluate(() => [innerWidth, document.documentElement.clientWidth, document.fonts.check('500 16px Outfit'),
      ...[...document.querySelectorAll('.top a')].map((a) => Math.round(a.getBoundingClientRect().width * 10) / 10)].join(' '))
    expect((await page.locator('.top').boundingBox())!.height, sizes).toBeLessThan(60)
  })

test('going backward by keyboard never leaves a link under the top bar, even a two-row one', async ({ page, viewport }) => {
  if (viewport!.width < 800) await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/about')
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await page.locator('footer a').last().focus()
  for (let step = 0; step < 30; step++) {
    await page.keyboard.press('Shift+Tab')
    const hidden = await page.evaluate(async () => {
      // Safari moves the page to a focused link on the next frame it draws, so nobody sees it before then.
      for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame)
      const on = document.activeElement!
      const under = document.querySelector('.top')!.getBoundingClientRect().bottom - on.getBoundingClientRect().top
      return on !== document.body && !on.closest('.top') && under > 0 ? `${on.tagName} ${on.textContent} by ${under}` : ''
    })
    expect(hidden).toBe('')
  }
})

test('small links and fold headings leave room for a finger', async ({ page }) => {
  // A tap just under the words still lands on them.
  const roomy = async (target: Locator) => {
    await target.scrollIntoViewIfNeeded()
    expect(await target.evaluate((node) => {
      const { x, bottom } = node.getBoundingClientRect()
      return node.contains(document.elementFromPoint(x + 5, bottom + 9))
    })).toBe(true)
  }
  await page.goto('/')
  await roomy(page.getByRole('link', { name: 'See the scoreboard' }))
  await page.goto('/scoreboard')
  await roomy(page.locator('summary').first())
  await page.goto(SPOT)
  await roomy(page.locator('.track a[href*="quickbase"]'))
})

test('how reports were closed stays a list, one way under another', async ({ page }) => {
  await page.goto('/scoreboard')
  const ways = page.locator('.ways li')
  await expect(ways).toHaveCount(4)
  const tops = await ways.evaluateAll((rows) => rows.map((row) => row.getBoundingClientRect().top))
  expect(new Set(tops).size).toBe(4)
})

test("the front page doesn't fetch the About page's pictures", async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await page.goto('/', { waitUntil: 'networkidle' })
  expect(asked.filter((url) => /gabriela|post[^/]*\.webp/.test(url))).toEqual([])
  await page.goto('/about')
  await expect(page.locator('img[src*="gabriela"]')).toHaveJSProperty('complete', true)
})

test("a phone's top bar is one row even before our font arrives", async ({ page, viewport }) => {
  test.skip(viewport!.width > 800, 'Only a phone is tight.')
  await page.route('**/*.woff2', (route) => route.abort())
  await page.goto('/')
  // The public site's words: the beta, which the tests build, has a shorter button and a language button.
  await page.locator('.top nav .btn').evaluate((button) => {
    for (const other of button.parentElement!.querySelectorAll(':scope > :not(a)')) other.remove()
    button.textContent = 'Report a pothole'
  })
  expect((await page.locator('.top').boundingBox())!.height).toBeLessThan(60)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport!.width)
})

test('with wider text spacing, nothing in the top bar runs into anything else', async ({ page }) => {
  await page.goto('/')
  await page.locator('body').evaluate((body) => {
    body.style.letterSpacing = '0.12em'
    body.style.wordSpacing = '0.16em'
    for (const node of body.querySelectorAll<HTMLElement>('.top *')) node.style.letterSpacing = '0.12em'
  })
  expect(await page.locator('.top nav a').evaluateAll((links) => links.filter((link) => link.scrollWidth > link.clientWidth + 1).length)).toBe(0)
})
