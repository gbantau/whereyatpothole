// The owner's data page, with made-up rows and no server.
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { expect, test, type Page } from '@playwright/test'
import { look } from '../../scripts/owner/look.ts'
import { row, streets } from '../city.ts'

const file = (name: string) => readFileSync(`scripts/owner/${name}`, 'utf8')
const columns = [['service_request', 'Service Request #'], ['final_address', 'Address'], ['request_status', 'Request Status'], ['status', 'Status'], ['date_created', 'Date Created'], ['longitude', 'Longitude']]
  .map(([fieldName, name]) => ({ fieldName: fieldName!, name: name! }))
const made = (n: number, over = {}) => row({ service_request: `2026-100000${n}`, ...over })
const rows = [
  made(1, { status: 'Reviewed', final_address: ' 6012  BULLARD AVE', longitude: '-89.96' }),
  made(2, { final_address: '6014 BULLARD AVE', longitude: '-89.9594' }),
  // Shares every word with the first block, but is another place.
  made(3, { final_address: '6000 BULLARD AVE & CURRAN RD', longitude: '-89.9' }),
  made(4, { date_created: '2021-03-01T09:00:00.000', request_status: 'Closed', status: undefined, case_close_date: '2021-04-10T09:00:00.000' }),
  made(5, { final_address: '6012 CURRAN RD', date_created: '2026-10-02T09:00:00.000', status: undefined }),
]
const data = { ...look(rows, columns, streets, '2026-12-25', '2026-03-30'), reasons: [{ request_reason: 'Pothole', n: '9' }], updated: 1_798_000_000 }

const total = (page: Page) => page.locator('strong[role=status]')
const filter = (page: Page, name: string) => page.getByLabel(`Filter by ${name}`, { exact: true })

test.beforeEach(async ({ page }) => {
  await page.route('http://owner.test/**', (route) => {
    const { pathname } = new URL(route.request().url())
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: file('page.html') })
    if (pathname === '/page.js') return route.fulfill({ contentType: 'text/javascript', body: stripTypeScriptTypes(file('page.ts')) })
    return pathname === '/data' ? route.fulfill({ json: data }) : route.abort()
  })
  await page.goto('http://owner.test/')
  await expect(total(page)).toHaveText('All 5')
})

test("shows the city's words and spaces exactly, and marks what is ours", async ({ page }) => {
  await filter(page, 'Status').selectOption('Reviewed')
  const cells = page.locator('tbody td')
  expect(await cells.nth(1).evaluate((cell) => (cell as HTMLElement).innerText)).toBe(' 6012  BULLARD AVE')
  await expect(cells.nth(1)).not.toHaveClass(/ours/)
  await expect(cells.nth(2)).toHaveText('6000 block of Bullard Ave')
  await expect(cells.nth(2)).toHaveClass(/ours/)
  await page.getByRole('button', { name: '2026-1000001' }).click()
  await expect(page.getByRole('dialog')).toContainText('Request Status: Pending. Status: Reviewed')
})

test('sorts and filters numbers as numbers', async ({ page }) => {
  const sort = page.locator('th button', { hasText: 'Longitude' })
  await sort.click()
  await expect(page.locator('tbody tr').first()).toContainText('-89.96')
  await expect(page.locator('tbody tr').last()).toContainText('-89.9')
  await filter(page, 'Days').fill('>=40')
  await expect(total(page)).toHaveText('2 of 5')
  await filter(page, 'Days').fill('40')
  await expect(total(page)).toHaveText('1 of 5')
})

test('a busiest block opens only its own reports, with no other filter left on', async ({ page }) => {
  const check = page.locator('.chips button').first()
  await check.click()
  await expect(check).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('link', { name: 'Busiest blocks' }).click()
  await page.getByRole('button', { name: '6000 block of Bullard Ave' }).click()
  await expect(total(page)).toHaveText('2 of 5')
  await expect(check).toHaveAttribute('aria-pressed', 'false')
})

test("each list counts what the other filters leave", async ({ page }) => {
  await filter(page, 'Request Status').selectOption('Closed')
  await expect(total(page)).toHaveText('1 of 5')
  await expect(filter(page, 'Status').locator('option', { hasText: 'Reviewed' })).toHaveText('Reviewed (0)')
  await expect(filter(page, 'Status').locator('option', { hasText: 'Reviewed' })).toBeDisabled()
  // Its own list still offers the other choice.
  await expect(filter(page, 'Request Status').locator('option', { hasText: 'Pending' })).toHaveText('Pending (4)')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(filter(page, 'Status').locator('option', { hasText: 'Reviewed' })).toHaveText('Reviewed (1)')
})

test('a band button pressed from another tab shows its group', async ({ page }) => {
  const band = page.locator('.flow [data-pick]').first()
  await band.click()
  const shown = await total(page).textContent()
  await page.getByRole('link', { name: 'City columns' }).click()
  await band.click()
  await expect(total(page)).toHaveText(shown!)
  await expect(band).toHaveAttribute('aria-pressed', 'true')
})
