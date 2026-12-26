import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { run } from '../pipeline/run.ts'
import { row, streets } from './city.ts'

// Pretend the cleaner has a mistake and lets a house number through.
vi.mock('../pipeline/clean.ts', async (original) => {
  const real = await original<typeof import('../pipeline/clean.ts')>()
  const clean: typeof real.clean = (...args) => real.clean(...args).map((report) => ({ ...report, place: '6012 Bullard Ave' }))
  return { ...real, clean }
})

test('the job itself runs the second privacy check, and accepting does not skip it', async () => {
  const many = Array.from({ length: 25_000 }, (_, i) => streets[i % streets.length]!)
  vi.stubGlobal('fetch', async (url: URL) => Response.json(url.pathname.includes('fdkj') ? many : [row()]))
  const folder = mkdtempSync(join(tmpdir(), 'pothole-'))
  expect(await run(folder, '2026-12-25', 'please')).toBe(false)
  expect(readdirSync(folder)).toEqual([])
})
