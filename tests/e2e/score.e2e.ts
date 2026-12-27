// Renee, Tony and the mayor: the score.
import { readFileSync } from 'node:fs'
import { expect, test } from './site.ts'
import type { Page } from '@playwright/test'

const goal = JSON.parse(readFileSync('data/city-counts.json', 'utf8')).weeklyGoals.at(-1)
const summary = JSON.parse(readFileSync('tests/fixtures/summary.json', 'utf8'))
const tally = (page: Page) => page.locator('.tally')
const show = (page: Page, change: object) => page.route('**/data/summary.json', (route) => route.fulfill({ json: { ...summary, ...change } }))

for (const [before, words] of [[309, 'Up from 309 in the 90 days before.'], [1500, 'Down from 1,500 in the 90 days before.'], [414, 'Same as the 90 days before.']] as const) {
  test(`S1: the front page shows places resolved, from 311 alone, after ${before} before`, async ({ page }) => {
    await show(page, { city: { ...summary.city, fixed: 414, fixedBefore: before } })
    await page.goto('/')
    await expect(tally(page)).toHaveCount(1)
    await expect(tally(page)).toContainText('414 locations resolved in the last 90 days')
    await expect(page.locator('.card.navy')).toContainText(`${words} The city's 311 data, through December 23.`)
    await expect(page.locator('main')).not.toContainText(/1,500 potholes|filled/)
    const gap = await tally(page).evaluate((row) =>
      row.querySelector('strong')!.getBoundingClientRect().left - row.querySelector('.tiles')!.getBoundingClientRect().right)
    expect(gap).toBeGreaterThan(0)
  })
}

test('the Scoreboard shows five numbers from 311, with their date and source', async ({ page }) => {
  await page.goto('/scoreboard')
  await expect(page.getByRole('heading', { level: 1, name: 'Scoreboard' })).toBeAttached()
  const { city } = summary.byReport
  // Two reports are old enough to judge, and neither was fixed.
  for (const [i, text] of [`${city.open} open reports`, `${city.made} new in Dec`, `${city.fixed} resolved in Dec`,
    `${city.typicalWait} days, typical wait`, '0 resolved in 90 days'].entries())
    await expect(tally(page).nth(i)).toContainText(text)
  await expect(page.getByRole('link', { name: "Source: the city's 311 data" }).first()).toHaveAttribute('href', 'https://data.nola.gov/d/2jgv-pqrq')
  await expect(page.locator('.board .sm')).toContainText(/Source: the city's 311 data .* as of December 23/)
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
  await expect(page.locator('.plot + .sm')).toContainText(`Of the ${fixed} resolved since October, ${summary.byReport.oldFixes} were for`)
  await expect(page.locator('.rows strong')).toHaveText([...Object.values(city.ages), ...Object.values(stages)].map(String))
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
  const byReport = structuredClone(summary.byReport)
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
        const boxes = [...document.querySelectorAll('.cols b')].map((label) => {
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
  await expect(page.getByText(`The city's goal: fill ${goal.potholes.toLocaleString('en-US')} potholes a week, set March 30. 311 counts reports, not potholes filled, so we can't say if it's met.`)).toBeVisible()
  await expect(page.locator('details')).toContainText('Of the reports made since 2023, 3 were closed, 2 of them as Resolved.')
  await expect(page.locator('details')).toContainText('Still open: 1. Resolved since March 30: 0.')
  await expect(page.locator('details').getByRole('link', { name: 'Source' })).toHaveAttribute('href', goal.source)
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
