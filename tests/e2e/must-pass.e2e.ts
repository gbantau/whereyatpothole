// Link previews and tab names. Preview makers read the page as sent and run none of our code.
import { readFileSync } from 'node:fs'
import { SPOT, expect, test } from './site.ts'

const words = JSON.parse(readFileSync('src/strings/en.json', 'utf8'))
const SITE = 'https://whereyatpothole.org'
const DESCRIPTION = "See what's happening with the potholes on your New Orleans street."
const TITLES = [
  ['/', ''],
  [SPOT, 'Napoleon Ave'],
  ['/spot/no-such-street', words.results.none],
  ['/search#q=Napoleon', 'Napoleon'],
  ['/near', words.near.title],
  ['/report/2026-9999999', words.report.missing],
  ['/report/nothing', 'nothing'],
  ['/area/b', words.areas.names.B],
  ['/scoreboard', words.nav.scoreboard],
  ['/about', words.nav.about],
  ['/nothing-here', words.notFound],
]

test('E8: a texted link has the name, description and share image, the same for every page', async ({ request }) => {
  const heads = new Set<string>()
  for (const [path] of TITLES) heads.add((await (await request.get(path!)).text()).match(/<head>[\s\S]*<\/head>/)![0])
  expect(heads.size).toBe(1)
  const [head] = [...heads]
  const tag = (name: string) => head!.match(new RegExp(`(?:name|property)="${name}" content="([^"]*)"`))?.[1]
  expect(tag('og:title')).toBe(words.name)
  expect(tag('description')).toBe(DESCRIPTION)
  expect(tag('og:description')).toBe(DESCRIPTION)
  expect(tag('twitter:card')).toBe('summary_large_image')
  const image = tag('og:image')!
  expect(image).toBe(`${SITE}/share-image.png`)
  const icon = head!.match(/rel="icon" href="([^"]*)"/)![1]!
  // The real address is read from this build. A missing file would come back as the page.
  for (const [file, type] of [[image.slice(SITE.length), 'image/png'], [icon, 'image/svg+xml']])
    expect((await request.get(file!)).headers()['content-type']).toContain(type)
})

test('each page names its own tab', async ({ page }) => {
  for (const [path, title] of TITLES) {
    await page.goto(path!)
    await expect(page).toHaveTitle(title ? new RegExp(`${title.replace(/[?()]/g, '\\$&')}.* · Where`) : words.name)
  }
})

test('a sticker\'s code opens Near me and a yard sign\'s opens the front page', async ({ page, request }) => {
  // The counts in Cloudflare come from these two addresses, so both stay a forward of their own.
  for (const [code, path] of [['/S', '/near'], ['/Y', '/']]) {
    const forward = await request.get(code!, { maxRedirects: 0 })
    expect([forward.status(), forward.headers().location]).toEqual([302, path])
    await page.goto(code!)
    await expect(page).toHaveURL(path!)
  }
  // With location refused, a scanner is asked for a street.
  await page.goto('/S')
  await expect(page.getByRole('heading', { level: 1, name: words.near.refused })).toBeVisible()
  await expect(page.getByRole('search')).toBeVisible()
  // A prompt nobody answers must not leave them stuck, and what they typed stays when location gives up.
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (_, refuse) => addEventListener('refuse', () => refuse!({} as GeolocationPositionError))
  })
  await page.goto('/S')
  await page.getByRole('search').locator('input').fill('Magazine')
  await page.evaluate(() => dispatchEvent(new Event('refuse')))
  await expect(page.getByRole('heading', { level: 1, name: words.near.refused })).toBeVisible()
  await expect(page.getByRole('search').locator('input')).toHaveValue('Magazine')
})
