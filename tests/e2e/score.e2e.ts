// Renee, Tony and the mayor: the score.
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'
import { expect, test } from './site.ts'
import type { Page } from '@playwright/test'

const summary = JSON.parse(readFileSync('tests/fixtures/summary.json', 'utf8'))
const tally = (page: Page) => page.locator('.tally')
const show = (page: Page, change: object) => page.route('**/data/summary.json', (route) => route.fulfill({ json: { ...summary, ...change } }))

for (const [before, words] of [[309, 'Up from 309 in the 90 days before.'], [1500, 'Down from 1,500 in the 90 days before.'], [414, 'Same as the 90 days before.']] as const) {
  test(`S1: the front page shows places resolved, from 311 alone, after ${before} before`, async ({ page }) => {
    await show(page, { city: { ...summary.city, fixed: 414, fixedBefore: before } })
    await page.goto('/')
    await expect(tally(page)).toHaveCount(1)
    await expect(tally(page)).toContainText('414 locations with a report Resolved, last 90 days')
    await expect(page.locator('.card.navy')).toContainText(`${words} The city's 311 data, through December 23.`)
    await expect(page.locator('main')).not.toContainText(/1,500 potholes|filled/)
    const gap = await tally(page).evaluate((row) =>
      row.querySelector('strong')!.getBoundingClientRect().left - row.querySelector('.tiles')!.getBoundingClientRect().right)
    expect(gap).toBeGreaterThan(0)
  })
}

test('the Scoreboard shows five numbers from 311, with their date and source', async ({ page }) => {
  await page.goto('/scoreboard')
  const { city } = summary.byReport
  // Two reports are old enough to judge, and neither was fixed.
  for (const [i, text] of [`${city.open} open, made since 2023`, `${city.made} new in Dec`, `${city.fixed} resolved in Dec`,
    `${city.typicalWait} typical days open`, '0 resolved in 90 days'].entries())
    await expect(tally(page).nth(i)).toContainText(text)
  await expect(page.getByRole('link', { name: "Source: the city's 311 data" }).first()).toHaveAttribute('href', 'https://data.nola.gov/d/2jgv-pqrq')
  await expect(page.locator('.board .sm')).toContainText(/Source: the city's 311 data\s.* as of December 23/)
})

test('the Scoreboard says so when our data does not load', async ({ page }) => {
  await page.route('**/data/summary.json', (route) => route.abort())
  await page.goto('/scoreboard')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('90 days reads as one in so many', async ({ page }) => {
  await page.route('**/data/summary.json', (route) => route.fulfill({
    json: { ...summary, byReport: { ...summary.byReport, in90: { due: 518, fixed: 99 } } },
  }))
  await page.goto('/scoreboard')
  await expect(tally(page).last()).toContainText('1 in 5 resolved in 90 days')
})

test('the chart says every quarter in words, waits and city status match our data', async ({ page }) => {
  await page.goto('/scoreboard')
  const { quarters, city, stages } = summary.byReport
  await expect(page.locator('.plot li')).toHaveCount(8)
  for (const [i, { made, fixed, other }] of quarters.entries())
    await expect(page.locator('.plot li').nth(i)).toContainText(`: ${made} reported, ${fixed} resolved, ${other} closed another way`)
  await expect(page.locator('.plot li').first()).toContainText('Jan–Mar 2025')
  await expect(page.locator('.plot li').last()).toContainText('Oct–Dec so far')
  const { fixed } = quarters.at(-1)
  await expect(page.locator('.plot + .sm')).toContainText(`Of those ${fixed} resolved, ${summary.byReport.oldFixes} were for`)
  await expect(page.locator('.rows strong')).toHaveText([...Object.values(city.ages), ...Object.values(stages)].map(String))
})

// As big as the real numbers, as of December 23, 2026.
const months = Array.from({ length: 48 }, (_, i) => ({ date: new Date(Date.UTC(2023, i, 0)).toISOString().slice(0, 10), open: i === 19 ? 3619 : 2701 + i * 10 }))
const BIG = {
  ...summary.byReport, older: 761, backlog: [...months, { date: '2026-12-23', open: 3007 }],
  pace: { recent: { made: 44, closed: 69 } },
  closings: { Resolved: 1585, 'Duplicate Request': 1075, 'Referred to External Agency': 852, other: 69 },
}
const showBig = async (page: Page, over = {}, asOf = summary.asOf) => {
  await page.route('**/data/summary.json', (route) => route.fulfill({ json: { ...summary, asOf, byReport: { ...BIG, ...over } } }))
  await page.goto('/scoreboard')
}

test('the backlog says if it is shrinking and where that comes from, and guesses no year for reaching 0', async ({ page }) => {
  await showBig(page)
  const panel = page.locator('.panel').first()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Backlog shrinking: 69 reports closed a week, 44 new')
  await expect(panel.locator('h1 + p')).toHaveText(/^Resolved or closed another way, in the 90 days through December 23/)
  await expect(panel.getByRole('img')).toHaveAccessibleName('Open reports: 2,701 when 2023 began, 3,619 at the highest month\'s end, July 31, 2024, 3,007 now.')
  await expect(panel.locator('.trend b')).toHaveText(['New machines announced', '2,701 open', '3,619 peak', '3,007 now'])
  await expect(panel).toContainText('including 761 made before 2023')
  await expect(page.locator('main')).not.toContainText(/reach(es|ing)? 0|0 in 20/i)
  await expect(panel.getByRole('link', { name: 'Fox 8, December 22, 2026' })).toHaveAttribute('href', /fox8live/)
})

test('the backlog is drawn: every month, the peak at its place, and the machines on their day', async ({ page }) => {
  await showBig(page)
  const line = await page.locator('.trend i').evaluate((node) =>
    [...getComputedStyle(node).clipPath.matchAll(/([\d.]+)% calc\(([\d.]+)%/g)].map(([, x, y]) => [Number(x), Number(y)]))
  const across = (date: string) => ((Date.parse(date) - Date.parse('2022-12-31')) / (Date.parse('2028-12-22') - Date.parse('2022-12-31'))) * 100
  const paint = await page.locator('.trend i').evaluate((node) => [getComputedStyle(node).background, node.clientHeight > 100])
  expect(paint).toEqual([expect.stringContaining('rgb(20, 33, 61)'), true])
  await expect(page.locator('.trend > span:not(.dot)')).toHaveText(['2023', '2024', '2025', '2026', '2027', '2028'])
  // Once along the top of the line, and back along its bottom.
  expect(line).toHaveLength(49 * 2)
  const top = line.slice(0, 49)
  expect(top.indexOf(top.toSorted(([, a], [, b]) => a! - b!)[0]!)).toBe(19)
  expect(top[19]![0]).toBeCloseTo(across('2024-07-31'), 1)
  // Twice as many open is twice as high.
  expect((100 - top[19]![1]!) / (100 - top[48]![1]!)).toBeCloseTo(3619 / 3007, 2)
  expect(await page.locator('.shown').evaluate((node) => parseFloat((node as HTMLElement).style.left))).toBeCloseTo(across('2026-12-22'), 1)
})

test('a growing or steady backlog says so', async ({ page }) => {
  for (const [closed, words] of [[30, 'Backlog growing: 44 new reports a week, 30 closed'], [44, 'Backlog steady: 44 new reports a week, 44 closed'], [45, 'Backlog shrinking: 45 reports closed a week, 44 new']] as const) {
    await showBig(page, { pace: { recent: { made: 44, closed } } })
    const panel = page.locator('.panel', { has: page.locator('.trend') })
    await expect(panel.getByRole('heading')).toHaveText(words)
  }
})

test('the ring shows how reports were closed, in the city\'s words and the chart\'s colors', async ({ page }) => {
  await showBig(page)
  await expect(page.locator('.ring')).toContainText('56%Closed another way')
  await expect(page.locator('.ring b')).toHaveText(['44%', '30%', '24%'])
  await expect(page.locator('.ways li')).toHaveText(['Resolved 44%', 'Duplicate Request 30%', 'Referred to External Agency 24%', 'Other reasons 2%'])
  await expect(page.locator('.ring ~ .sm')).toHaveText('Of the reports made since 2023, 3,581 were closed since January 2025.')
  // The first of the eight quarters moves along with the data.
  await showBig(page, { quarters: [{ ...BIG.quarters[0], start: '2025-04-01' }, ...BIG.quarters.slice(1)] })
  await expect(page.locator('.ring ~ .sm')).toHaveText('Of the reports made since 2023, 3,581 were closed since April 2025.')
  const slices = await page.locator('.ring').evaluate((ring) => getComputedStyle(ring).backgroundImage)
  const GREEN = await page.locator('.cols .fixed').first().evaluate((node) => getComputedStyle(node).backgroundColor)
  const BLUE = await page.locator('.cols .sent').first().evaluate((node) => getComputedStyle(node).backgroundColor)
  const colored = [...slices.matchAll(/(rgb\([^)]*\)) ([\d.]+)%/g)].filter(([, color]) => color !== 'rgb(255, 255, 255)').map(([, color, at]) => [color, Math.round(Number(at))])
  expect([slices, colored.filter(([color]) => color === GREEN), colored.filter(([color]) => color === BLUE).length]).toEqual([slices, [[GREEN, 0], [GREEN, 44]], 6])
  const color = (selector: string) => page.locator(selector).first().evaluate((node) => getComputedStyle(node).backgroundColor)
  for (const [i, chart] of [GREEN, BLUE, BLUE, BLUE].entries()) expect(await color(`.ways li:nth-child(${i + 1}) .dot`)).toBe(chart)
})

test('the quarters count every closing, and say how many were Resolved', async ({ page }) => {
  await showBig(page, { quarters: [...BIG.quarters.slice(0, 7), { start: '2026-10-01', made: 570, fixed: 450, other: 234 }] })
  await expect(page.locator('.panel h2').first()).toHaveText('Since October 2026: 684 closed (450 Resolved), 570 new')
})

test('the backlog comes first with the quarters beside it, then the five numbers, then the closings beside the districts', async ({ page }) => {
  await page.setViewportSize({ width: 813, height: 597 })
  await showBig(page)
  await expect(page.locator('main :is(h1, h2)')).toHaveText([/^Backlog/, /^Since October 2026: /, 'By district', 'How reports were closed', 'Time waiting', 'City status'])
  const [backlog, chart, districts, ring, waits] = await page.locator('.panel').evaluateAll((panels) => panels.map((panel) => panel.getBoundingClientRect().toJSON() as DOMRect))
  expect([chart!.top, ring!.top]).toEqual([backlog!.top, districts!.top])
  expect(chart!.left).toBeGreaterThan(backlog!.right)
  expect(ring!.left).toBeGreaterThan(districts!.right)
  const board = (await page.locator('.board').boundingBox())!
  expect([board.y >= chart!.bottom, districts!.top >= board.y + board.height, waits!.top > ring!.bottom]).toEqual([true, true, true])
  await expect(page.locator('.panel', { has: page.locator('table') }).locator('.legend li')).toHaveText(['Waiting up to 30 days', '30+ days', '1+ year'])
})

test('every district has its numbers and a way to its page', async ({ page }) => {
  await page.goto('/scoreboard')
  const shows = async (by: string, areas: typeof summary.byLocation, heads: string[]) => {
    await expect(page.getByRole('radio', { name: by })).toBeChecked()
    await expect(page.getByRole('table')).toHaveCount(1)
    await expect(page.getByRole('columnheader')).toHaveText(heads)
    await expect(page.locator('tbody tr:visible')).toHaveCount(5)
    for (const area of 'ABCDE') {
      const { open, made, fixed, typicalWait } = areas[area]
      const line = page.locator('tbody tr:visible', { has: page.locator(`a[href="/area/${area.toLowerCase()}"]`) })
      await expect(line.locator('td')).toHaveText([open, made, fixed, open ? typicalWait : '–'].map((value) => value.toLocaleString('en-US')))
    }
  }
  const reports = ['District', 'Open', 'New in Dec', 'Resolved in Dec', 'Typical days open']
  await shows('Reports', summary.byReport.areas, reports)
  await page.getByText('Locations', { exact: true }).click()
  // The hidden radio button once scrolled the switch, and its words with it.
  expect(await page.locator('.by div').evaluate((node) => node.scrollTop)).toBe(0)
  await shows('Locations', summary.byLocation, ['District', 'Waiting', 'New report in Dec', 'Resolved in Dec', 'Typical days open'])
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  // By keyboard, with a ring that shows where you are. Safari's :focus-visible ends at the first arrow key, so the switch doesn't use it.
  await page.reload()
  await page.keyboard.press('Tab')
  await page.getByRole('radio', { name: 'Reports' }).focus()
  await expect(page.locator('.by div')).toHaveCSS('outline-style', 'solid')
  await page.keyboard.press('ArrowRight')
  await shows('Locations', summary.byLocation, ['District', 'Waiting', 'New report in Dec', 'Resolved in Dec', 'Typical days open'])
  await expect(page.locator('.by div')).toHaveCSS('outline-style', 'solid')
  // A district's page says what the table says by location.
  const { open, typicalWait } = summary.byLocation.B
  expect(typicalWait).not.toBe(summary.byReport.areas.B.typicalWait)
  await page.goto('/area/b')
  await expect(page.locator('.stat .big').first()).toHaveText(`${open}`)
  await expect(page.locator('.stat .big').last()).toHaveText(`${typicalWait}`)
  await page.goBack()
  await page.locator('tbody a:visible').first().click()
  await expect(page).toHaveURL(/\/area\/[a-e]$/)
})

/** How far the page scrolls sideways, how many chart labels touch another, and how many words are cut off. On a phone, the district table may scroll in its own box. */
const overlaps = (page: Page) => page.evaluate(() => {
  const box = (label: Element) => {
    const range = document.createRange()
    range.selectNodeContents(label)
    return range.getBoundingClientRect()
  }
  const boxes = [...document.querySelectorAll('.cols b, .trend b, .trend > span, .ring b, .ring strong')].map(box)
  const over = boxes.filter((a, i) => boxes.some((b, j) => j > i &&
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4))
  const cut = [...document.querySelectorAll('.ways strong, .rows strong, .trend b')].map(box).filter(({ left, right }) => left < 0 || right > innerWidth)
  const table = document.querySelector('table')!.parentElement!
  const hidden = innerWidth > 390 && table.scrollWidth > table.clientWidth ? 1 : 0
  return [document.documentElement.scrollWidth - innerWidth, over.length, cut.length + hidden]
})

test('the words on the backlog never touch, now or in the years ahead', async ({ page }) => {
  for (const [asOf, open] of [['2026-12-23', 3007], ['2026-12-23', 3900], ['2027-02-01', 3007], ['2028-06-01', 2000]] as const) {
    await showBig(page, { backlog: [...months, { date: asOf, open }] }, asOf)
    for (const width of [390, 813])
      for (const size of ['16px', '32px']) {
        await page.setViewportSize({ width, height: 597 })
        await page.evaluate((text) => (document.documentElement.style.fontSize = text), size)
        await page.evaluate(() => document.fonts.ready)
        expect([asOf, open, width, size, ...(await overlaps(page))]).toEqual([asOf, open, width, size, 0, 0, 0])
      }
  }
})

test('the years under the backlog keep a gap, when there are the most of them', async ({ page }) => {
  for (const asOf of ['2026-12-31', '2028-12-20', '2029-02-01']) {
    await showBig(page, { backlog: [...months, { date: asOf, open: 3007 }] }, asOf)
    for (const [width, size] of [[320, '16px'], [390, '16px'], [390, '32px'], [1280, '32px']] as const) {
      await page.setViewportSize({ width, height: 844 })
      await page.evaluate((text) => (document.documentElement.style.fontSize = text), size)
      await page.evaluate(() => document.fonts.ready)
      const years = await page.locator('.trend > span:not(.dot)').evaluateAll((labels) => labels.map((label) => label.getBoundingClientRect().toJSON() as DOMRect))
      const gaps = years.slice(1).map(({ left }, i) => left - years[i]!.right)
      expect(Math.min(...gaps), `${asOf} at ${width}: ${gaps}`).toBeGreaterThan(4)
      expect(years[0]!.left).toBeGreaterThan(4)
    }
  }
})

test('numbers as big as the real ones fit, with no two on top of each other, and with text at 200%', async ({ page }) => {
  const byReport = structuredClone(BIG)
  Object.assign(byReport.city, { open: 3007, made: 156, fixed: 140, typicalWait: 791 })
  for (const area of Object.values(byReport.areas)) Object.assign(area!, { open: 1834, made: 142, fixed: 127, typicalWait: 1938 })
  for (const quarter of byReport.quarters) Object.assign(quarter, { made: 274, fixed: 39, other: 252 })
  Object.assign(byReport.quarters.at(-1), { made: 9, fixed: 3, other: 2 }) // a quarter that has just begun
  await page.route('**/data/summary.json', (route) => route.fulfill({ json: { ...summary, byReport } }))
  for (const width of [390, 620, 800, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/scoreboard')
    for (const size of ['16px', '32px']) {
      await page.evaluate((text) => (document.documentElement.style.fontSize = text), size)
      await page.evaluate(() => document.fonts.ready)
      expect([width, size, ...(await overlaps(page))]).toEqual([width, size, 0, 0, 0])
    }
  }
})

test('both charts show before scrolling in a small laptop window, with the quarters in even rows', async ({ page }) => {
  // The second is 1,000 wide, less a scrollbar.
  for (const [width, rows] of [[813, 2], [985, 1]] as const) {
    await page.setViewportSize({ width, height: 597 })
    await showBig(page)
    for (const chart of ['.plot', '.trend']) {
      const { y, height } = (await page.locator(chart).boundingBox())!
      expect(y + height).toBeLessThan(597)
    }
    const tops = await page.locator('.plot li').evaluateAll((all) => all.map((one) => one.getBoundingClientRect().top))
    expect(new Set(tops).size).toBe(rows)
  }
})

test('the weekly number is the last 90 days, and an exact half rounds up', async ({ page }) => {
  // 225 places in 90 days is 17.5 a week.
  const half = { ...summary, city: { ...summary.city, fixed: 225 } }
  await page.route('**/data/summary.json', (route) => route.fulfill({ json: half }))
  await page.goto('/scoreboard')
  await expect(page.locator('details')).toContainText('18 locations resolved a week (last 90 days).')
})

for (const day of ['2026-12-31', '2027-01-01', '2027-01-05']) {
  test(`S4: every number still makes sense on ${day}`, async ({ page }) => {
    await page.clock.setFixedTime(`${day}T18:00:00Z`)
    for (const path of ['/', '/scoreboard']) {
      await page.goto(path)
      await expect(page.locator('main')).toContainText(day < '2027' ? /December 23(?!, 2026)/ : 'December 23, 2026')
    }
    // The data still ends in December, so the month and quarter do too.
    await expect(tally(page).nth(1)).toContainText('new in Dec')
    await expect(page.locator('.plot li').last()).toContainText('Oct–Dec so far')
    await page.goto('/search#q=2026-1342799')
    await expect(page.locator('main')).toContainText('6000 block of Bullard Ave')
  })
}

test('how we got these numbers opens to the arithmetic', async ({ page }) => {
  await page.goto('/scoreboard')
  await page.getByText('How we got these numbers').click()
  await expect(page.locator('details')).not.toContainText(/goal|1,500/)
  await expect(page.locator('details')).toContainText('Of the reports made since 2023, 3 were closed, 2 of them as Resolved.')
  await expect(page.locator('details')).toContainText('Still open: 1. Resolved since March 30: 0.')
})

test('the About page has the owner, every photo credit, and how to reach us', async ({ page }) => {
  await page.goto('/about')
  await expect(page.getByRole('heading', { level: 1, name: 'Why this exists' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['The post that got me going', 'Other cities have potholes. We decorate ours.',
    'In 2016 we threw one a party.', 'How a pothole happens', 'The new machines: grind off the top, pave it fresh.', "The catch: a new top can't fix a leaky pipe.", 'Good questions', 'Say hello'])
  await expect(page.locator('main')).toContainText("not connected to the City of New Orleans or Where Y'at Magazine")
  await expect(page.locator('figure')).toHaveCount(3)
  for (const figure of await page.locator('figure').all()) {
    await expect(figure.getByRole('link', { name: 'Infrogmation of New Orleans' })).toBeVisible()
    await expect(figure.getByRole('link', { name: /CC BY 2/ })).toHaveAttribute('href', /creativecommons\.org/)
  }
  await expect(page.locator('.card.gold')).toContainText("a new top can't fix a leaky pipe.")
  await page.getByText('Status', { exact: true }).click()
  await expect(page.getByText("We don't check the street. The city's page may just say Closed.")).toBeVisible()
  await expect(page.locator('.card.gold')).toContainText("City says: full blocks in a week. No city count of blocks done that we've found.")
  await expect(page.locator('.card.gold').getByRole('link', { name: "See what's planned near you" })).toHaveAttribute('href', 'https://nola.gov/icc/')
  // Water leaks go to the water board, which 311 doesn't reach. Only a road caving in goes to 311.
  await expect(page.locator('details', { hasText: 'Something dangerous?' })).toContainText('Road caving in: call 311, weekdays 8 to 5. Any other time, call 911. Water leaking out of the street: call the water board at 504-52-WATER.')
  // The owner asked for no words about counting visits.
  await expect(page.locator('details', { hasText: 'Your privacy' })).not.toContainText('Cloudflare')
  const water = page.locator('a', { hasText: '504-52-WATER' })
  await expect(water).toHaveCount(2)
  for (const call of await water.all()) await expect(call).toHaveAttribute('href', 'tel:504-529-2837')
  // The four causes are one short row, on a phone too.
  const causes = page.locator('.causes li')
  await expect(causes).toHaveCount(4)
  expect(new Set(await Promise.all((await causes.all()).map(async (one) => (await one.boundingBox())!.y))).size).toBe(1)
  await expect(page.locator('main')).not.toContainText('We list every correction')
  await expect(page.getByRole('link', { name: 'hello@whereyatpothole.org' })).toHaveAttribute('href', 'mailto:hello@whereyatpothole.org')
  // A link written into our words must never show its brackets.
  await expect(page.locator('main')).not.toContainText('](')
})

test('a photo credit moves fully into view when a keyboard reaches it', async ({ page }) => {
  await page.goto('/about')
  const credits = page.locator('.photos a')
  await expect(credits).toHaveCount(7) // six credits, and the source for the party
  for (const credit of await credits.all()) {
    // Not the Tab key, because Safari skips links with it.
    await credit.focus()
    await expect(credit).toBeInViewport({ ratio: 1 })
  }
})

test("the focus ring shows on the purple card's source link", async ({ page }) => {
  await page.goto('/about')
  await page.keyboard.press('Tab') // so the browser shows focus rings
  const source = page.locator('.purple a')
  await source.focus()
  await expect(source).toHaveCSS('outline-color', 'rgb(245, 184, 46)')
})

test("the owner's photo loads, says who it is, and is round", async ({ page }) => {
  await page.goto('/about')
  const face = page.getByRole('img', { name: /^Gabriela, smiling/ })
  await expect(face).toHaveJSProperty('naturalWidth', 390)
  expect(await face.boundingBox()).toMatchObject({ width: 104, height: 104 })
})

test("the mayor's video loads nothing from Instagram until a tap, then plays on the page", async ({ page, baseURL }) => {
  const elsewhere: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (!url.startsWith(baseURL!) && !url.startsWith('data:')) elsewhere.push(url)
  })
  // A stand-in, so tests never contact Instagram. Our security header still has to let it in.
  await page.route('https://www.instagram.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<p>The player</p>' }))
  await page.goto('/about')
  await expect(page.getByRole('img', { name: 'Play the video' })).toHaveJSProperty('naturalWidth', 900)
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await page.waitForLoadState('networkidle')
  expect(elsewhere).toEqual([])
  const there = page.getByRole('link', { name: 'Open it there' })
  await expect(there).toHaveAttribute('href', 'https://www.instagram.com/reel/DhOyNBQgNbw')
  await page.getByRole('button', { name: 'Play the video' }).click()
  await expect(page.frameLocator('iframe').getByText('The player')).toBeVisible()
  await expect(page.locator('iframe')).toBeFocused()
  // Above the player, so it is still in sight if the player stays blank.
  await expect(there).toBeInViewport({ ratio: 1 })
  expect(elsewhere).toEqual(['https://www.instagram.com/reel/DhOyNBQgNbw/embed/'])
  await page.setViewportSize({ width: 320, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('the numbers on tiles grow with the text, whole and on the screen', async ({ page }) => {
  const byReport = { ...BIG, city: { ...BIG.city, open: 3007, made: 156, fixed: 140, typicalWait: 791 }, in90: { due: 518, fixed: 99 } }
  await page.route('**/data/summary.json', (route) => route.fulfill({ json: { ...summary, byReport } }))
  for (const width of [390, 620, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/scoreboard')
    const tiles = () => page.locator('.board .tiles').evaluateAll((all) => all.map((row) => {
      const { width, height } = row.querySelector('span')!.getBoundingClientRect()
      return { width, height, right: row.getBoundingClientRect().right }
    }))
    await expect(tally(page)).toHaveCount(5)
    const before = await tiles()
    await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
    for (const [i, { width: across, height, right }] of (await tiles()).entries()) {
      expect(height).toBeGreaterThan(before[i]!.height * 1.5)
      expect(across).toBeGreaterThan(height * 0.75)
      expect(right).toBeLessThanOrEqual(width)
    }
  }
})

test('by location, every number shows on the smallest phone, and high contrast marks the side picked', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  const big = { open: 514, ages: { new: 27, mid: 162, old: 325 }, typicalWait: 720, made: 44, fixed: 24 }
  await show(page, { byLocation: Object.fromEntries([...'ABCDE'].map((area) => [area, big])) })
  await page.goto('/scoreboard')
  await page.getByText('Locations', { exact: true }).click()
  expect(await page.locator('.panel', { has: page.locator('table') }).evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0)
  await expect(page.locator('.by label').last()).toHaveCSS('outline-style', 'solid')
  await expect(page.locator('.by label').first()).toHaveCSS('outline-style', 'none')
})

test('scrolling the district table sideways keeps the district names in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await showBig(page)
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
  const panel = page.locator('.panel', { has: page.locator('table') })
  await panel.evaluate((node) => { node.scrollLeft = 9999 })
  expect(await panel.evaluate((node) => node.scrollLeft)).toBeGreaterThan(20)
  const [name, edge] = [(await page.locator('tbody th').first().boundingBox())!, (await panel.boundingBox())!]
  expect(name.x).toBeGreaterThanOrEqual(edge.x)
  // Its own background, so the numbers slide under it.
  await expect(page.locator('tbody th').first()).toHaveCSS('background-color', 'rgb(255, 255, 255)')
})

test('a number in the thousands fits its bar on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  const quarters = summary.byReport.quarters.map((quarter: object) => ({ ...quarter, made: 2888, fixed: 1204, other: 1688 }))
  await show(page, { byReport: { ...summary.byReport, quarters } })
  await page.goto('/scoreboard')
  await expect(page.locator('.cols b').first()).toBeVisible()
  const spills = await page.locator('.cols i b:not(.out)').evaluateAll((all) =>
    all.filter((b) => b.textContent!.length > 3 && b.getBoundingClientRect().width > b.parentElement!.getBoundingClientRect().width).length)
  expect(spills).toBe(0)
})
