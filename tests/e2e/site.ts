// Every browser test runs on December 25, 2026, against a stand-in for the map service.
import { expect, test as base } from '@playwright/test'

export { expect }
export const SPOT = '/spot/napoleon-ave-at-s-saratoga-st'
export const TILES = 'https://tiles.openfreemap.org/**'

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.context().route(TILES, (route) =>
      route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        ...(route.request().url().endsWith('/planet')
          ? { json: { tiles: ['https://tiles.openfreemap.org/t/{z}/{x}/{y}.pbf'], maxzoom: 14 } }
          : { body: '' }),
      }),
    )
    await page.clock.setFixedTime('2026-12-25T18:00:00Z')
    await use(page)
  },
})
