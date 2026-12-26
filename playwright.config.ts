import { defineConfig, devices } from '@playwright/test'

const phone = { viewport: { width: 390, height: 844 } }
const laptop = { viewport: { width: 1280, height: 800 } }

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '*.e2e.ts',
  forbidOnly: !!process.env.CI,
  workers: process.env.CI ? 2 : undefined, // GitHub's machines have two cores, and Playwright would use one
  use: { baseURL: 'http://localhost:8787' },
  webServer: { command: 'wrangler dev --port 8787', url: 'http://localhost:8787', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'phone-chromium', use: { ...devices['Pixel 7'], ...phone } },
    { name: 'phone-webkit', use: { ...devices['iPhone 15'], ...phone } },
    { name: 'laptop-chromium', use: { ...devices['Desktop Chrome'], ...laptop } },
    // On Linux, Firefox can draw the map only with a screen, so CI gives it a virtual one.
    { name: 'laptop-firefox', use: { ...devices['Desktop Firefox'], ...laptop, headless: !process.env.CI, launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } } } },
    { name: 'laptop-webkit', use: { ...devices['Desktop Safari'], ...laptop } },
  ],
})
