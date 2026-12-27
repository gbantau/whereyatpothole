// Renee, Tony and the mayor: the score.
import { readFileSync } from 'node:fs'
import { expect, test } from './site.ts'
import type { Page } from '@playwright/test'

const counts = JSON.parse(readFileSync('data/city-counts.json', 'utf8')) as { potholesFilled: object[] }
const summary = JSON.parse(readFileSync('tests/fixtures/summary.json', 'utf8'))
const cityReports = async (page: Page, filled: number, through: string, today = '2027-01-18') => {
  const from = new Date(Date.parse(through) - 6 * 86_400_000).toISOString().slice(0, 10)
  const week = { from, through, filled, published: through, source: 'https://example.org/count' }
  await page.route('**/assets/city-counts*.json', (route) =>
    route.fulfill({ json: { ...counts, potholesFilled: [...counts.potholesFilled, week] } }),
  )
  await page.clock.setFixedTime(`${today}T18:00:00Z`)
}
const tally = (page: Page) => page.locator('.tally')
const JUDGING = /over!|to go|brass band|on the nose|The goal is/
const GOLD = 'rgb(245, 184, 46)'

test('the front page shows the goal and one count, with its dates', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: "The city's goal: fill 1,500 potholes a week" })).toBeVisible()
  await expect(tally(page)).toHaveCount(1)
  await expect(tally(page)).toContainText('600 filled a week, on average')
  await expect(page.locator('.navy').first()).toContainText('As of September 10, the city\'s last total.')
  await expect(page.getByRole('img', { name: '600 a week is 40% of the goal' })).toBeVisible()
  await expect(page.locator('main')).not.toContainText('No 2026 count')
  const gap = await tally(page).evaluate((row) =>
    row.querySelector('strong')!.getBoundingClientRect().left - row.querySelector('.tiles')!.getBoundingClientRect().right)
  expect(gap).toBeGreaterThan(0)
})

test('the Scoreboard shows the goal, the city count with its date and source, and five numbers from 311', async ({ page }) => {
  await page.goto('/scoreboard')
  await expect(page.getByRole('heading', { level: 1, name: "The city's goal: fill 1,500 potholes a week" })).toBeVisible()
  await expect(page.locator('.goal')).toContainText('About 600 · city count, September 10')
  await expect(page.getByRole('link', { name: 'city count, September 10' })).toHaveAttribute('href', /govdelivery\.com/)
  await expect(page.getByRole('img', { name: '600 a week is 40% of the goal' })).toBeVisible()
  const { city } = summary.byReport
  // Two reports are old enough to judge, and neither was fixed.
  for (const [i, text] of [`${city.open} open reports`, `${city.made} new in Dec`, `${city.fixed} resolved in Dec`,
    `${city.typicalWait} days, typical wait`, '0 resolved in 90 days'].entries())
    await expect(tally(page).nth(i)).toContainText(text)
  await expect(page.getByRole('link', { name: "Source: the city's 311 data" }).first()).toHaveAttribute('href', 'https://data.nola.gov/d/2jgv-pqrq')
  await expect(page.locator('.board .sm')).toContainText(/Source: the city's 311 data .* as of December 23/)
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
  pace: { recent: { made: 44, closed: 69, zero: '2029-03-22' }, sinceGoal: { made: 43, closed: 52, zero: '2033-03-13' } },
  closings: { Resolved: 1585, 'Duplicate Request': 1075, 'Referred to External Agency': 852, other: 69 },
}
const show = async (page: Page, over = {}) => {
  await page.route('**/data/summary.json', (route) => route.fulfill({ json: { ...summary, byReport: { ...BIG, ...over } } }))
  await page.goto('/scoreboard')
}

test('the backlog says if it is shrinking, when it could reach 0, and where that comes from', async ({ page }) => {
  await show(page)
  const panel = page.locator('.panel', { has: page.locator('.trend') })
  await expect(panel.getByRole('heading')).toHaveText('Backlog shrinking: 69 closed a week, 44 new')
  await expect(panel).toContainText('If the last 90 days keep up, open reports reach 0 in 2029.')
  await expect(panel.getByRole('img')).toHaveAccessibleName('Open reports: 2,701 when 2023 began, 3,619 at the peak on July 31, 2024, 3,007 now.')
  await expect(panel.locator('.trend b')).toHaveText(['New machines announced', '2,701 open', '3,619 peak', '3,007 now', '0 in 2029?'])
  await expect(panel).toContainText('including 761 made before 2023')
  await expect(panel).toContainText('since the goal began on March 30, open reports reach 0 in 2033.')
  await expect(panel.getByRole('link', { name: 'Fox 8, December 22, 2026' })).toHaveAttribute('href', /fox8live/)
})

test('a growing or steady backlog says so, and gives no year', async ({ page }) => {
  for (const [closed, words] of [[30, 'Backlog growing: 44 new a week, 30 closed'], [44, 'Backlog steady: 44 new a week, 44 closed'], [45, 'Backlog shrinking: 45 closed a week, 44 new']] as const) {
    const pace = { made: 44, closed, zero: null }
    await show(page, { pace: { recent: pace, sinceGoal: pace } })
    const panel = page.locator('.panel', { has: page.locator('.trend') })
    await expect(panel.getByRole('heading')).toHaveText(words)
    await expect(panel).toContainText('open reports reach 0 no time soon.')
    await expect(panel.locator('.guess, .end')).toHaveCount(0)
  }
})

test('the ring shows how reports were closed, in the city\'s words and the chart\'s colors', async ({ page }) => {
  await show(page)
  await expect(page.locator('.ring')).toContainText('56%closed another way')
  await expect(page.locator('.ring b')).toHaveText(['44%', '30%', '24%'])
  await expect(page.locator('.ways li')).toHaveText(['Resolved 44%', 'Duplicate Request 30%', 'Referred to External Agency 24%', 'Other reasons 2%'])
  await expect(page.locator('.ring ~ .sm')).toHaveText('3,581 reports closed since January 2025.')
  const color = (selector: string) => page.locator(selector).first().evaluate((node) => getComputedStyle(node).backgroundColor)
  expect(await color('.ways .fixed')).toBe(await color('.cols .fixed'))
  expect(await color('.ways .sent')).toBe(await color('.cols .sent'))
})

test('the closings sit beside the chart, and the waits beside the districts', async ({ page }) => {
  await page.setViewportSize({ width: 813, height: 597 })
  await show(page)
  await expect(page.locator('.panel h2')).toHaveText([/^Since October 2026: /, 'How reports were closed', /^Backlog/, 'By district', 'Time waiting', 'City status'])
  const [chart, ring, , districts, waits] = await page.locator('.panel').evaluateAll((panels) => panels.map((panel) => panel.getBoundingClientRect().toJSON() as DOMRect))
  expect([ring!.top, waits!.top]).toEqual([chart!.top, districts!.top])
  expect(ring!.left).toBeGreaterThan(chart!.right)
  await expect(page.locator('.panel', { has: page.locator('table') }).locator('.legend li')).toHaveText(['30 days or less', '30+ days', '1+ year'])
})

test('every district has its numbers and a way to its page', async ({ page }) => {
  await page.goto('/scoreboard')
  const { areas } = summary.byReport
  await expect(page.locator('tbody tr')).toHaveCount(5)
  for (const area of 'ABCDE') {
    const { open, made, fixed, typicalWait } = areas[area]
    const line = page.locator('tbody tr', { has: page.locator(`a[href="/area/${area.toLowerCase()}"]`) })
    await expect(line.locator('td')).toHaveText([open, made, fixed, open ? typicalWait : '–'].map((value) => value.toLocaleString('en-US')))
  }
  await page.locator('tbody a').first().click()
  await expect(page).toHaveURL(/\/area\/[a-e]$/)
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
      const [sideways, clashes] = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('.cols b, .trend b, .ring b, .ring strong')].map((label) => {
          const range = document.createRange()
          range.selectNodeContents(label)
          return range.getBoundingClientRect()
        })
        const over = boxes.filter((a, i) => boxes.some((b, j) => j > i &&
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4))
        return [document.documentElement.scrollWidth - innerWidth, over.length]
      })
      expect([width, size, sideways, clashes]).toEqual([width, size, 0, 0])
    }
  }
})

test('the chart shows before scrolling in a small laptop window', async ({ page }) => {
  await page.setViewportSize({ width: 813, height: 597 })
  await page.goto('/scoreboard')
  const plot = (await page.locator('.plot').boundingBox())!
  expect(plot.y + plot.height).toBeLessThan(597)
})

for (const [filled, words] of [
  [675, "675 filled. The goal is 1,500. Next week's a new week."],
  [1300, '1,300 filled. 200 to go.'],
  [1500, '1,500 on the nose.'],
  [0, '0 filled.'],
] as const) {
  test(`a week of ${filled} says so, with its dates and source`, async ({ page }) => {
    await cityReports(page, filled, '2027-01-16')
    await page.goto('/scoreboard')
    await expect(page.locator('.cheer')).toContainText(words)
    await expect(page.locator('.goal')).toContainText(`${filled.toLocaleString('en-US')} · city count, January 16`)
    await expect(page.getByRole('link', { name: 'city count' })).toHaveAttribute('href', 'https://example.org/count')
    await expect(page.locator('.board')).not.toHaveCSS('background-color', GOLD)
    await expect(page.locator('main')).not.toContainText('No 2027 count')
  })
}

test('a beaten goal turns the score gold', async ({ page }) => {
  await cityReports(page, 1800, '2027-01-16')
  await page.goto('/')
  await expect(page.locator('.card.gold')).toContainText("1,800 filled. That's 300 over! Somebody cue the brass band.")
  await expect(page.locator('.card.gold')).toHaveCSS('background-color', GOLD)
  await expect(tally(page).first()).toContainText("filled January 10 to January 16, by the city's count")
  await expect(page.locator('.card.gold')).not.toContainText('last total')
  await page.goto('/scoreboard')
  await expect(page.locator('.board.gold')).toHaveCSS('background-color', GOLD)
})

test('S2: a week more than 14 days old gives way to the average, and nothing says behind, met or beat', async ({ page }) => {
  await cityReports(page, 1800, '2027-01-03')
  await page.goto('/scoreboard')
  await expect(page.locator('.goal')).toContainText('About 600 · city count, September 10, 2026')
  await expect(page.locator('main')).not.toContainText(JUDGING)
  await expect(page.locator('main')).not.toContainText('No 2027 count')
})

test('a weekly number that ends in exactly a half rounds up', async ({ page }) => {
  // 1,159 fixed in 266 days is 30.5 a week.
  const half = { ...summary, asOf: '2026-12-20', sinceGoal: { from: '2026-03-30', fixed: 1159 } }
  await page.route('**/data/summary.json', (route) => route.fulfill({ json: half }))
  await page.goto('/scoreboard')
  await expect(page.locator('details')).toContainText('From March 30 to December 20, 1,159 places were resolved, about 31 a week.')
})

for (const day of ['2026-12-31', '2027-01-01', '2027-01-05']) {
  test(`S4: every number still makes sense on ${day}`, async ({ page }) => {
    await page.clock.setFixedTime(`${day}T18:00:00Z`)
    for (const path of ['/', '/scoreboard']) {
      await page.goto(path)
      await expect(page.locator('main')).toContainText(day < '2027' ? /September 10(?!, 2026)/ : 'September 10, 2026')
      await expect(page.locator('.cheer')).toHaveText(day < '2027' ? [] : ['No 2027 count yet'])
      await expect(page.locator('main')).not.toContainText(JUDGING)
      if (path === '/') await expect(tally(page)).toContainText(day < '2027' ? '600 filled a week, on average' : '600 filled a week in 2026, on average')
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
  await expect(page.getByText('19,092 potholes filled in 2026 as of September 10. We count about 14,100 of them, over 23.6 weeks. We leave out about 5,000 filled before the goal began.')).toBeVisible()
  await expect(page.locator('details')).toContainText('Of the reports made since 2023, 3 were closed, 2 of them as Resolved.')
  await expect(page.locator('details')).toContainText('Still open: 1. Resolved since March 30: 0.')
  await expect(page.locator('details').getByRole('link', { name: 'Fox 8' })).toHaveAttribute('href', /fox8live/)
})

test('the Why page has the story, a credit for every photo, and no embeds', async ({ page }) => {
  await page.goto('/why')
  await expect(page.getByRole('heading', { name: 'Why this exists' })).toBeVisible()
  await expect(page.locator('main')).toContainText("not connected to the City of New Orleans or Where Y'at Magazine")
  await expect(page.locator('figure')).toHaveCount(3)
  for (const figure of await page.locator('figure').all()) {
    await expect(figure.getByRole('link', { name: 'Infrogmation of New Orleans' })).toBeVisible()
    await expect(figure.getByRole('link', { name: /CC BY 2/ })).toHaveAttribute('href', /creativecommons\.org/)
  }
  await expect(page.locator('.card.gold')).toContainText('no city count yet')
  await expect(page.locator('iframe')).toHaveCount(0)
})
