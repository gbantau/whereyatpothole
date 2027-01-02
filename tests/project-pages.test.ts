// The project links are typed by hand, and a look-alike address would pass every other check.
import { expect, test } from 'vitest'
import pages from '../data/project-pages.json'

test('every project page is on nola.gov, with no bracket to cut its link short', () => {
  for (const url of Object.values(pages)) expect(url).toMatch(/^https:\/\/nola\.gov\/[^()\s]+$/)
})
