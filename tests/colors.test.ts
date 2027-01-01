import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// The map draws on a canvas, where no browser test can read a color.
test('"Sent elsewhere" is light blue on the map, as in its key and lists', () => {
  expect(readFileSync('src/map.ts', 'utf8')).toContain("'sent', '#3D8FD1'")
  expect(readFileSync('src/style.css', 'utf8')).toContain('.key .dot.sent, .row .dot.sent, .track .dot.sent { background: #3d8fd1; }')
})
