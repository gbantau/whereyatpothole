import AxeBuilder from '@axe-core/playwright'
import { SPOT, expect, test } from './site.ts'

test('a tester sends a note with the page filled in, and it survives a failed send', async ({ page }) => {
  const sent: Record<string, string>[] = []
  await page.route('**/feedback', (route) => {
    sent.push(route.request().postDataJSON())
    return sent.length === 1 ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: { number: 84 } })
  })
  await page.goto(SPOT)
  const open = page.getByRole('button', { name: 'Feedback' })
  await expect(page.locator('.track')).toBeVisible()
  await open.focus()
  await page.keyboard.press('Enter')
  const box = page.getByRole('dialog', { name: 'What’s going on?' })
  await expect(box).toContainText('Napoleon Ave at S Saratoga St')
  await expect(box).toContainText(SPOT)
  await expect(box).toContainText('city data from December 23')
  await expect(box).toContainText('No errors noticed')
  expect((await new AxeBuilder({ page }).include('dialog.note').analyze()).violations).toEqual([])
  const send = box.getByRole('button', { name: 'Send' })
  await send.click()
  expect(sent).toHaveLength(0) // needs a kind and a note first
  await box.getByText('Confusing').click()
  await box.getByLabel('Tell us what happened').fill('What does Reopen mean?')
  await send.click()
  await expect(box.getByRole('alert')).toContainText('didn’t send')
  await expect(box.getByLabel('Tell us what happened')).toHaveValue('What does Reopen mean?')
  await expect(send).toBeFocused()
  // Closing the box keeps an unsent note.
  await box.getByRole('button', { name: 'Close' }).click()
  await open.click()
  await expect(box.getByLabel('Tell us what happened')).toHaveValue('What does Reopen mean?')
  await send.click()
  const done = page.getByRole('dialog', { name: 'Got it. That’s ticket 84.' })
  await expect(done).toBeVisible()
  expect(sent[1]).toMatchObject({ kind: 'Confusing', text: 'What does Reopen mean?', page: 'Napoleon Ave at S Saratoga St' })
  expect(sent[1]!.address).toContain(SPOT)
  await done.getByRole('button', { name: 'Send another' }).click()
  await expect(box.getByLabel('Tell us what happened')).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(box).toBeHidden()
  await expect(open).toBeFocused()
})

test('a map that failed to load is in the note', async ({ page }) => {
  await page.context().route('https://tiles.openfreemap.org/**', (route) => route.abort())
  await page.goto(SPOT)
  await expect(page.locator('.map.off')).toBeVisible()
  await page.getByRole('button', { name: 'Feedback' }).click()
  await expect(page.getByRole('dialog')).toContainText("The map didn't load")
})

test('the button never hides the last words on a page', async ({ page }) => {
  for (const path of ['/', SPOT, '/scoreboard', '/about', '/area/b']) {
    await page.goto(path)
    await expect(page.locator('footer')).toContainText('December 23')
    // Scrolls again each time, because the page grows while the map loads.
    await expect.poll(() => page.evaluate(() => {
      scrollTo(0, document.body.scrollHeight)
      const last = document.createRange()
      last.selectNodeContents(document.querySelector('footer')!.lastChild!)
      const [words, button] = [last, document.querySelector('.feedback')!].map((part) => part.getBoundingClientRect())
      return words!.bottom <= button!.top || words!.right <= button!.left
    }), path).toBe(true)
  }
})

test('beside the panel, the button covers no district button, color button or zoom button', async ({ page, viewport }) => {
  test.skip(viewport!.width < 800, 'On a phone the page scrolls under it')
  await page.setViewportSize({ width: 813, height: 597 })
  for (const path of ['/', '/area/b']) {
    await page.goto(path)
    await expect(page.locator('.map[data-pins]')).toBeVisible({ timeout: 20_000 })
    const button = (await page.locator('.feedback').boundingBox())!
    for (const other of await page.locator('.areas, .key, .maplibregl-ctrl-group').all()) {
      const { x, y, width, height } = (await other.boundingBox())!
      expect(x + width <= button.x || button.x + button.width <= x || y + height <= button.y || button.y + button.height <= y).toBe(true)
    }
  }
})

test('the button steps aside while a pop-up is open on the map', async ({ page }) => {
  await page.goto(SPOT)
  await expect(page.locator('.map[data-pins]')).toBeVisible({ timeout: 20_000 })
  await page.locator('.map canvas').click()
  await expect(page.locator('.maplibregl-popup')).toBeVisible()
  await expect(page.locator('.feedback')).toBeHidden()
  await page.locator('.maplibregl-popup-close-button').click()
  await expect(page.locator('.feedback')).toBeVisible()
})

test('a screenshot is shrunk to a small JPEG and sent with the note', async ({ page }) => {
  let sent: Record<string, string> = {}
  await page.route('**/feedback', (route) => {
    sent = route.request().postDataJSON()
    return route.fulfill({ json: { number: 84 } })
  })
  await page.goto('/scoreboard')
  await expect(page.locator('.plot')).toBeVisible()
  const picture = await page.screenshot({ fullPage: true })
  await page.getByRole('button', { name: 'Feedback' }).click()
  const box = page.getByRole('dialog')
  await box.getByText('Confusing').click()
  await box.getByLabel('Tell us what happened').fill('Look')
  await box.getByLabel(/Screenshot/).setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: picture })
  expect((await new AxeBuilder({ page }).include('dialog.note').analyze()).violations).toEqual([])
  await box.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('dialog', { name: 'Got it. That’s ticket 84.' })).toBeVisible()
  // Every JPEG begins this way.
  expect(sent.shot).toMatch(/^\/9j\//)
  expect(sent.shot!.length).toBeLessThanOrEqual(60_000)
})

test('a pasted picture is shown and can be removed, and pasted words stay words', async ({ page }) => {
  await page.goto('/scoreboard')
  await page.getByRole('button', { name: 'Feedback' }).click()
  const box = page.getByRole('dialog')
  const paste = (words: boolean) => box.evaluate((dialog, words) => {
    const clipboardData = new DataTransfer()
    clipboardData.items.add(new File(['x'], 'image.png', { type: 'image/png' }))
    if (words) clipboardData.items.add('hello', 'text/plain')
    // Firefox drops the files from a made-up ClipboardEvent, so they are put on a plain one.
    dialog.dispatchEvent(Object.assign(new Event('paste', { bubbles: true }), { clipboardData }))
  }, words)
  const remove = box.getByRole('button', { name: 'Remove screenshot' })
  await paste(true)
  await expect(remove).toBeHidden()
  await paste(false)
  await expect(remove).toBeVisible()
  await remove.click()
  // A real picture, so there is something to draw.
  await box.getByLabel(/Screenshot/).setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: await page.screenshot() })
  await expect(box.getByRole('img', { name: 'The screenshot you’re sending' })).toBeVisible()
  await remove.click()
  await expect(remove).toBeHidden()
  await expect(box.getByLabel(/Screenshot/)).toHaveValue('')
})

test('a see-through picture is sent on white, not black', async ({ page }) => {
  let shot = ''
  await page.route('**/feedback', (route) => {
    shot = route.request().postDataJSON().shot
    return route.fulfill({ json: { number: 84 } })
  })
  await page.goto('/scoreboard')
  const clear = await page.evaluate(() => Object.assign(document.createElement('canvas'), { width: 20, height: 20 }).toDataURL().split(',')[1]!)
  await page.getByRole('button', { name: 'Feedback' }).click()
  const box = page.getByRole('dialog')
  await box.getByText('Confusing').click()
  await box.getByLabel('Tell us what happened').fill('Look')
  // getContext has not been called on it, so every pixel is see-through.
  await box.getByLabel(/Screenshot/).setInputFiles({ name: 'clear.png', mimeType: 'image/png', buffer: Buffer.from(clear, 'base64') })
  await box.getByRole('button', { name: 'Send' }).click()
  await expect.poll(() => shot).not.toBe('')
  const red = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/jpeg;base64,${data}`
    await image.decode()
    const paint = document.createElement('canvas').getContext('2d')!
    paint.drawImage(image, 0, 0)
    return paint.getImageData(5, 5, 1, 1).data[0]
  }, shot)
  expect(red).toBeGreaterThan(240)
})

test('a file that is not a picture still lets the words go, and says so', async ({ page }) => {
  await page.route('**/feedback', (route) => route.fulfill({ json: { number: 84 } }))
  await page.goto('/scoreboard')
  await page.getByRole('button', { name: 'Feedback' }).click()
  const box = page.getByRole('dialog')
  await box.getByText('Confusing').click()
  await box.getByLabel('Tell us what happened').fill('Look')
  await box.getByLabel(/Screenshot/).setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from('nope') })
  await box.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('The words arrived, but the screenshot didn’t.')).toBeVisible()
})

test('browser translators leave the letter tiles, the language button and the water board alone', async ({ page }) => {
  for (const path of ['/', '/scoreboard', '/es/scoreboard']) {
    await page.goto(path)
    await expect(page.locator('footer a')).toBeVisible()
    for (const tiles of await page.locator('.tiles').all()) await expect(tiles).toHaveAttribute('translate', 'no')
  }
  await expect(page.locator('.languages button')).toHaveAttribute('translate', 'no')
  await page.goto('/about')
  for (const call of await page.locator('a', { hasText: '504-52-WATER' }).all()) await expect(call).toHaveAttribute('translate', 'no')
})
