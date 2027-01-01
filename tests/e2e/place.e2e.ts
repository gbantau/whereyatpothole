// One place, like tracking a package: where the report is, what comes next, and one thing to do. See docs/place-page.md.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import type { Report } from '../../pipeline/clean.ts'
import { SPOT, expect, test } from './site.ts'

const CANAL = '/spot/100-block-of-canal-st'
/** Shows made-up reports at one block, on December 23, 2026. */
const at = async (page: Page, reports: Partial<Report>[], projects: object[] = []) => {
  const report = { district: 'B', place: '100 block of Canal St', kind: 'block', lat: 29.95, lon: -90.07, detail: 'Pending', status: 'open', closed: null }
  await page.route('**/data/reports.json', (route) => route.fulfill({ json: {
    schema: 1, asOf: '2026-12-23', checkedAt: '2026-12-25', projects, reports: reports.map((over) => ({ ...report, ...over })) } }))
}
const stops = (page: Page) => page.locator('.track li')

for (const [path, days, now, next, step, phone] of [
  ['/spot/napoleon-ave-at-s-saratoga-st', '64 days with Public Works', 'Inspectedupdated Nov 2026', 'Resolvedusually over a year', 'No news by January? Call 311.', null],
  ['/spot/1500-block-of-elysian-fields-ave', '283 days with Public Works', 'Pendingupdated Mar 2026', 'Resolved', 'Call 311', '311'],
  ['/spot/800-block-of-teche-st', '993 days with Public Works', 'Reopenupdated Jun 2024', 'Resolvedusually over a year', 'Call Freddie King III District C councilmember, 504-658-1030', '504-658-1030'],
  ['/spot/6000-block-of-bullard-ave', '52 days with Public Works', 'Reviewedupdated Dec 2026', 'Street project\u00a0↗\uFE0E\u00a0(opens in a new tab)due Mar 2027', 'No news by January? Call 311.', null],
  ['/spot/100-block-of-n-hennessey-st', '94 days since it was sent to the Sewerage & Water Board', 'Referred to External Agencyclosed Sep 2026', 'Resolved311 stops tracking', 'Call the water board 504-529-2837', '504-529-2837'],
  ['/spot/500-block-of-canal-st', '197 days with the property owner', 'Referred to Property Ownerclosed Jun 2026', 'Resolved311 stops tracking', 'Call 311', '311'],
] as const) {
  test(`${path} shows who has it, three stops and one next step`, async ({ page }) => {
    await page.goto(path)
    await expect(page.getByRole('img', { name: days })).toBeVisible()
    await expect(stops(page).nth(1)).toHaveText(now)
    await expect(stops(page).nth(2)).toHaveText(next)
    await expect(page.locator('.ask')).toContainText(step)
    if (phone) await expect(page.locator('.ask .btn')).toHaveAttribute('href', `tel:${phone}`)
    else await expect(page.locator('.ask .btn')).toHaveCount(0)
  })
}

test('the next step changes on day 90 and after a year, and a place with no district calls 311', async ({ page }) => {
  for (const [created, district, step] of [
    ['2026-09-25', 'B', 'No news by December?'], ['2026-09-24', 'B', 'Call 311'], ['2025-12-23', 'B', 'Call 311'], ['2025-12-22', 'B', '504-658-1020'], ['2025-12-22', null, 'Call 311'],
  ] as const) {
    await at(page, [{ id: '2026-1000001', created, district }])
    await page.goto(CANAL)
    await expect(page.locator('.ask')).toContainText(step)
    await page.unroute('**/data/reports.json')
  }
})

test('after a year, the button names the councilmember for that district', async ({ page }) => {
  // From https://council.nola.gov/councilmembers/, checked December 26, 2026.
  for (const [district, name, phone] of [
    ['A', 'Aimee McCarron', '504-658-1010'], ['B', 'Lesli Harris', '504-658-1020'], ['C', 'Freddie King III', '504-658-1030'],
    ['D', 'Eugene J. Green', '504-658-1040'], ['E', 'Jason Hughes', '504-658-1050'],
  ] as const) {
    await at(page, [{ id: '2025-1000001', created: '2025-01-01', district }])
    await page.goto(CANAL)
    await expect(page.locator('.ask .btn')).toHaveText(`Call ${name} District ${district} councilmember, ${phone}`)
    await expect(page.locator('.ask .btn')).toHaveAttribute('href', `tel:${phone}`)
    await page.unroute('**/data/reports.json')
  }
})

test('a referral with no name says another agency, and 311 is who to ask', async ({ page }) => {
  await at(page, [{ id: '2026-1000001', status: 'sent_elsewhere', detail: 'Referred to External Agency', created: '2026-01-01', closed: '2026-12-22' }])
  await page.goto(CANAL)
  await expect(page.getByRole('img', { name: '1 day with another agency' })).toBeVisible()
  await expect(page.locator('.ask .btn')).toHaveText('Call 311 to ask who')
})

test('an open report the city gives to no agency only says it is waiting', async ({ page }) => {
  await at(page, [{ id: '2026-1000001', created: '2026-12-13' }])
  await page.goto(CANAL)
  await expect(page.getByRole('img', { name: '10 days waiting' })).toBeVisible()
  await expect(stops(page).nth(1)).toHaveText('Pending')
})

test('a street project past its date says so, and is no reason to wait', async ({ page }) => {
  const project = (name: string, end: string) => ({ name, phase: 'Construction', start: '2024-01-05', end, places: ['100 block of Canal St'] })
  await at(page, [{ id: '2025-1000001', created: '2025-01-01', agency: 'Public Works' }], [project('Old Smoothing', '2026-03-31')])
  await page.goto(CANAL)
  await expect(stops(page).nth(2)).toHaveText('Street project\u00a0↗\uFE0E\u00a0(opens in a new tab)was due Mar 2026')
  await expect(page.locator('.ask .btn')).toContainText('504-658-1020')
  // Of two projects, the one still coming is the one to watch.
  await page.unroute('**/data/reports.json')
  await at(page, [{ id: '2025-1000001', created: '2025-01-01' }], [project('Old Smoothing', '2026-03-31'), project('New Smoothing', 'Apr-Jun 2027')])
  await page.reload()
  // A project still ahead never replaces the step.
  await expect(stops(page).nth(2)).toHaveText('Street project\u00a0↗\uFE0E\u00a0(opens in a new tab)due Jun\u00a02027')
  await expect(page.locator('.ask .btn')).toContainText('504-658-1020')
  await page.locator('summary', { hasText: 'Street project' }).click()
  await expect(page.locator('main')).toContainText('New Smoothing')
})

test("a street project is in the city's words, and never said to cover this pothole", async ({ page }) => {
  for (const path of ['/spot/6000-block-of-bullard-ave', '/report/2026-1342799']) {
    await page.goto(path)
    await page.locator('summary', { hasText: 'Street project' }).click()
    await expect(page.getByText('Bullard Smoothing (Made Up)').locator('..')).toContainText('Construction, June 5, 2025 to Jan-Mar 2027')
    await expect(page.locator('main')).toContainText('checked December 25, are for the whole project. It may not include this pothole')
  }
})

test("a street project's name in the timeline links to the city's page for it, or to its project map", async ({ page }) => {
  for (const [name, href] of [
    // A page with brackets in its address, which must come through whole.
    ['French Quarter ROW Improvements 2024', 'https://nola.gov/NEXT/Public-Works/Projects/2024-French-Quarter-Right-of-Way-%28ROW%29-Improvement'],
    ['Milan Group A (PMOPI)', 'https://nola.gov/NEXT/Public-Works/Projects/Milan-Group-A'],
    ['A Project With No Page', 'https://nola.gov/icc/'],
    // Named like something built into the browser.
    ['constructor', 'https://nola.gov/icc/'],
  ] as const) {
    await at(page, [{ id: '2025-1000001', created: '2025-01-01' }], [{ name, phase: 'Construction', start: '2024-01-05', end: 'Apr-Jun 2027', places: ['100 block of Canal St'] }])
    await page.goto(CANAL)
    await expect(stops(page).nth(2).getByRole('link', { name: /^Street project/ })).toHaveAttribute('href', href)
    await page.unroute('**/data/reports.json')
  }
})

const fakeShare = () => {
  Object.assign(window, { sent: [] })
  Object.assign(navigator, { share: async (what: object) => void (window as unknown as { sent: object[] }).sent.push(what) })
}
const sent = (page: Page) => page.evaluate(() => (window as unknown as { sent: object[] }).sent)

test("the share button hands the phone's menu the place's own address, never what was searched, in the page's language", async ({ page }) => {
  await page.addInitScript(fakeShare)
  await at(page, [{ id: '2025-1000001', created: '2025-01-01' }, { id: '2026-1000002', created: '2026-12-01' }])
  for (const [prefix, button] of [['', 'Send to a neighbor'], ['/es', 'Enviar a un vecino']] as const) {
    for (const from of ['/search#q=2026-1000002', '/report/2026-1000002', CANAL]) {
      await page.goto(prefix + from)
      await page.getByRole('button', { name: button }).press('Enter')
      const url = new URL(prefix + CANAL, page.url()).href
      expect(await sent(page)).toEqual([{ title: '100 block of Canal St', url }])
    }
  }
})

test('a report sent to another agency can be shared, and a place with nothing open has no button', async ({ page }) => {
  await page.goto('/spot/100-block-of-n-hennessey-st')
  await page.evaluate(() => Object.assign(navigator, { share: async () => {} }))
  await expect(page.getByRole('button', { name: 'Send to a neighbor' })).toBeVisible()
  await page.goto('/spot/2600-block-of-nashville-ave')
  await expect(page.locator('.track')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send to a neighbor' })).toHaveCount(0)
  // The card says Resolved, so an older report sent elsewhere doesn't bring the button back.
  await at(page, [{ id: '2024-1000001', created: '2024-01-01', status: 'sent_elsewhere', detail: 'Referred to External Agency', closed: '2024-02-01' }, { id: '2026-1000002', created: '2026-12-01', status: 'city_fixed', detail: 'Resolved', closed: '2026-12-10' }])
  await page.goto(CANAL)
  await expect(page.locator('.track')).toContainText('Resolved')
  await expect(page.getByRole('button', { name: 'Send to a neighbor' })).toHaveCount(0)
})

test('with no share menu, the button copies the link and says so', async ({ page }) => {
  await page.addInitScript(() => {
    delete (Navigator.prototype as Partial<Navigator>).share
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void Object.assign(window, { copied: text }) } })
  })
  await page.goto(SPOT)
  await page.getByRole('button', { name: 'Send to a neighbor' }).press('Enter')
  await expect(page.getByRole('status')).toHaveText('Link copied')
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toBe(page.url())
})

test("a place page shows the site's name on top, on a phone too, and the bar stays one row", async ({ page }) => {
  for (const width of [1280, 390, 360]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(SPOT)
    await expect(page.locator('.track')).toBeVisible()
    // A clipped box still counts as visible, so measure the name and try the share button under the pointer.
    if (width > 800) await expect(page.locator('.logo .tiles')).toBeVisible()
    else expect((await page.locator('.logo .hid').boundingBox())!.width).toBeGreaterThan(40)
    expect((await page.locator('h1').boundingBox())!.width).toBeGreaterThan(100)
    const share = page.getByRole('button', { name: 'Send to a neighbor' })
    await share.click({ trial: true })
    expect((await share.boundingBox())!.width).toBeGreaterThanOrEqual(44)
    expect((await page.getByRole('banner').boundingBox())!.height).toBeLessThanOrEqual(53)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  }
})

test('with large text the name steps aside, so nothing on top overlaps', async ({ page }) => {
  await page.goto(SPOT)
  await expect(page.locator('.track')).toBeVisible()
  for (const [width, size] of [[390, '32px'], [320, '32px'], [390, '24px']] as const) {
    await page.setViewportSize({ width, height: 800 })
    await page.evaluate((size) => (document.documentElement.style.fontSize = size), size)
    expect((await page.locator('.logo .hid').boundingBox())!.width, `${width} ${size}`).toBeLessThanOrEqual(1)
    // Still the link's name for a screen reader.
    await expect(page.getByRole('banner').getByRole('link', { name: "Where Y'at Pothole?" })).toBeVisible()
  }
})

test('a resolved place has two stops, and a way to disagree', async ({ page }) => {
  await page.goto('/spot/2600-block-of-nashville-ave')
  await expect(stops(page)).toHaveText(['ReportedDec 2026', 'Resolvedclosed Dec 2026'])
  // Checked, never opened: it is the city's real form.
  await expect(page.getByRole('link', { name: 'Still a hole? Report it again' })).toHaveAttribute('href', 'https://nola311.org/service-request')
  await expect(page.locator('.tally')).toHaveCount(0)
  await expect(page.getByText('Other ways to push')).toHaveCount(0)
})

for (const [id, line, lead] of [
  ['2026-1000003', /#1000003: Duplicate Request, closed \w+\s\d{4}\. This one is still open\./, '#1000001'],
  ['2026-1000006', /#1000006: Resolved, closed \w+\s\d{4}\. This one is still open\./, '#1342799'],
] as const) {
  test(`looking up ${id} says what happened to it, then follows what matters now`, async ({ page }) => {
    await page.goto(`/report/${id}`)
    await expect(page.locator('main')).toContainText(line)
    await expect(page.locator('.track')).toContainText(lead)
  })
}

test('looking up a report that is open, or was sent on, follows that one', async ({ page }) => {
  await page.goto('/report/2026-1000002')
  await expect(page.getByRole('img', { name: '37 days with Public Works' })).toBeVisible()
  await expect(page.locator('.track')).toContainText('#1000002')
  await at(page, [
    { id: '2026-1000001', created: '2026-01-01' },
    { id: '2026-1000002', status: 'sent_elsewhere', detail: 'Referred to External Agency', agency: 'Sewerage & Water Board', created: '2026-02-01', closed: '2026-12-13' },
  ])
  await page.goto('/report/2026-1000002')
  await expect(page.getByRole('img', { name: '10 days since it was sent to the Sewerage & Water Board' })).toBeVisible()
  await expect(page.locator('main')).toContainText('Another report here is still open.')
  await page.goto(CANAL)
  await expect(page.locator('main')).toContainText('Another report went to the water board in Dec 2026.')
})

test('with no closing date, the page does not say when a report went to the water board', async ({ page }) => {
  await at(page, [{ id: '2026-1000002', status: 'sent_elsewhere', detail: 'Referred to External Agency', agency: 'Sewerage & Water Board', created: '2026-02-01', closed: null }])
  await page.goto('/report/2026-1000002')
  await expect(page.locator('.track')).toContainText('days with another agency')
  await expect(page.locator('.track')).not.toContainText('since it was sent')
  await at(page, [
    { id: '2026-1000001', created: '2026-01-01' },
    { id: '2026-1000002', status: 'sent_elsewhere', detail: 'Referred to External Agency', agency: 'Sewerage & Water Board', created: '2026-02-01', closed: null },
  ])
  await page.goto('/report/2026-1000001')
  await expect(page.locator('.track')).toBeVisible()
  await expect(page.locator('main')).not.toContainText('went to the water board in')
})

test('each report here is one tap away, newest first, with a link to the city when it has one', async ({ page }) => {
  await at(page, [
    { id: '2022-1000001', created: '2022-12-31' }, { id: '202300000001', created: '2023-01-01' },
    { id: '2023-1000002', created: '2023-02-01', status: 'city_fixed', detail: 'Resolved', closed: '2023-03-04' },
  ])
  await page.goto(CANAL)
  await expect(page.locator('details li').first()).toBeHidden()
  await page.getByText('All 3 reports here').click()
  await expect(page.locator('details').first().getByRole('listitem')).toHaveText([/^Resolved, closed Mar\s2023#1000002/, /^Pending, reported Jan\s2023#202300000001/, /^Pending, reported Dec\s2022#1000001/])
  await expect(page.locator('details').first().getByRole('link')).toHaveAttribute('href', /^https:\/\/opcd\.quickbase\.com\/.*\?rid=1000002$/)
})

test("every status is on the page before any tap, in the city's words, split by open and closed", async ({ page }) => {
  const closed = (detail: string, status: Report['status'], id: number) => ({ id: `2026-100000${id}`, status, detail, created: '2026-01-01', closed: '2026-06-02' })
  await at(page, [
    { id: '2026-1000001', created: '2026-01-01', detail: 'Inspected' },
    closed('Duplicate Request', 'duplicate', 2), closed('Duplicate Request', 'duplicate', 3), closed('Resolved', 'city_fixed', 4),
    closed('Not Enough Information- Resubmittal Required', 'closed_other', 5), closed('Pending', 'closed_other', 6), closed('Closed', 'closed_other', 7),
  ])
  await page.goto(CANAL)
  await expect(page.getByText('Open: 1 Inspected. Closed: 2 Duplicate Request, 1 Resolved, 1 Not Enough Information- Resubmittal Required, 1 Pending, 1 no reason shown.')).toBeVisible()
  await page.getByText('All 7 reports here').click()
  await expect(page.locator('details li', { hasText: '#1000006' })).toHaveText(/^Pending, closed Jun\s2026#/)
})

test('a place with one closed report says why it was closed, or that no reason is shown', async ({ page }) => {
  for (const [detail, closed, text] of [
    ['Captured by Project', '2026-06-02', 'Captured by Projectclosed Jun 2026'], ['Closed', '2026-06-02', 'ClosedJun 2026, no reason shown'], ['Closed', null, 'Closedno reason shown'], ['Unfounded', null, 'Unfoundedclosed'],
  ] as const) {
    await at(page, [{ id: '2026-1000001', status: 'closed_other', detail, created: '2026-01-01', closed }])
    await page.goto(CANAL)
    await expect(stops(page).nth(1)).toHaveText(text)
    await expect(page.locator('.stack > details')).toHaveCount(0)
    await page.unroute('**/data/reports.json')
  }
})

test('other ways to push are folded, and none is sent from here', async ({ page }) => {
  await page.goto(SPOT)
  await page.getByText('Other ways to push').click()
  const links = page.locator('details', { hasText: 'Other ways to push' }).getByRole('link')
  expect(await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')))).toEqual(
    ['tel:311', 'https://nola311.org/service-request', 'tel:504-529-2837', 'tel:504-658-1020', 'https://nola.gov/icc/'])
})

test('reports dated 2019 never claim a number of days or a month', async ({ page }) => {
  await page.goto('/report/2019-900001')
  await expect(page.locator('.tally')).toHaveText('Since 2019 or earlier, with Public Works')
  await expect(page.locator('main .stack')).not.toContainText(/\d days|May/)
})

test('a report dated 2019 but sent on later counts from the day it was sent', async ({ page }) => {
  await at(page, [{ id: '2019-900009', status: 'sent_elsewhere', detail: 'Referred to External Agency', created: '2019-05-01', closed: '2026-12-13' }])
  await page.goto(CANAL)
  await expect(page.getByRole('img', { name: '10 days with another agency' })).toBeVisible()
})

test('no word or date is split when text is at 200%', async ({ page }) => {
  await page.goto('/spot/100-block-of-n-hennessey-st')
  await page.getByText('Other ways to push').click()
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
  // A word on one line has one box. One that is split has two.
  expect(await page.locator('.track li, details:has(li) li').evaluateAll((items) => items.flatMap((item) => {
    const texts = document.createTreeWalker(item, NodeFilter.SHOW_TEXT)
    const split: string[] = []
    while (texts.nextNode()) if (!texts.currentNode.parentElement!.matches('.hid')) for (const { 0: word, index } of texts.currentNode.textContent!.matchAll(/[^\s-]+/g)) {
      const range = document.createRange()
      range.setStart(texts.currentNode, index)
      range.setEnd(texts.currentNode, index + word.length)
      if (range.getClientRects().length > 1) split.push(word)
    }
    return split
  }))).toEqual([])
})

test('the phone number on the button stays on one line when text is at 200%', async ({ page }) => {
  await page.goto('/spot/800-block-of-teche-st')
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
  expect(await page.getByText('504-658-1030', { exact: true }).first().evaluate((phone) => {
    const range = document.createRange()
    range.selectNodeContents(phone)
    return range.getClientRects().length
  })).toBe(1)
})

test('data from before this page still works', async ({ page }) => {
  await page.route('**/data/summary.json', async (route) => {
    const { usualWait, ...summary } = await (await route.fetch()).json()
    await route.fulfill({ json: summary })
  })
  await page.goto('/spot/800-block-of-teche-st')
  await expect(stops(page).nth(2)).toHaveText('Resolved')
})

test('the usual wait is in days, months or over a year', async ({ page }) => {
  for (const [days, text] of [[45, 'usually 45 days'], [288, 'usually 9 months'], [366, 'usually over a year'], [null, 'usually over a year']] as const) {
    await page.route('**/data/summary.json', async (route) => {
      const summary = await (await route.fetch()).json()
      await route.fulfill({ json: { ...summary, usualWait: { C: days } } })
    })
    await page.goto('/spot/800-block-of-teche-st')
    await expect(stops(page).nth(2)).toHaveText(`Resolved${text}`)
    await page.unroute('**/data/summary.json')
  }
})

test('a place page asks for one thing: the top bar has no second report button, and all folds open are accessible', async ({ page }) => {
  await page.goto('/spot/6000-block-of-bullard-ave')
  await expect(page.locator('.track')).toBeVisible()
  await expect(page.getByRole('banner').getByRole('link', { name: 'Report a pothole' })).toBeHidden()
  for (const fold of await page.locator('summary').all()) await fold.press('Enter')
  expect((await new AxeBuilder({ page }).exclude('.map').analyze()).violations).toEqual([])
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})

// Without U+FE0E after it, an iPhone draws the arrow as a blue emoji box.
test('the arrow on links that leave the site asks to be drawn as text', async ({ page }) => {
  await page.goto('/spot/napoleon-ave-at-s-saratoga-st')
  const arrows = page.locator('a[target="_blank"] span[aria-hidden]')
  await expect(page.locator('.track a[target="_blank"]').first()).toBeVisible()
  expect(new Set(await arrows.allTextContents())).toEqual(new Set(['\u2197\uFE0E']))
})
