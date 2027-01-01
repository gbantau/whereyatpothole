import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { expect, test } from 'vitest'
import { differences, notCompared, totals } from './merge-check.ts'
import type { Reports } from '../src/data.ts'

const { reports, checkedAt } = JSON.parse(readFileSync('tests/fixtures/reports.json', 'utf8')) as Reports

test('lists every number that is new, gone or different, and nothing else', () => {
  const before = { city: { open: 5, fixed: 2 }, zero: null, list: [1, 2] }
  expect(differences(before, structuredClone(before))).toEqual([])
  expect(differences(before, { city: { open: 6 }, zero: '2030-01-01', list: [1, 2, 3] })).toEqual([
    'city.open: 5, now 6', 'city.fixed: 2, now gone', 'zero: null, now 2030-01-01', 'list.2: not there, now 3',
  ])
})

test('says which files it can\'t compare', () => {
  expect(notCompared(['pipeline/clean.ts', 'pipeline/run.ts', 'pipeline/summarize.ts', 'data/places.json', 'data/streets.json', 'data/city-counts.json', 'src/map.ts', ''])).toEqual(['pipeline/clean.ts', 'pipeline/run.ts', 'data/places.json', 'data/streets.json', 'data/city-counts.json'])
})

test('a change to how a number is counted shows up, and the same code shows none', async () => {
  const other = mkdtempSync(`${tmpdir()}/other-`)
  for (const folder of ['pipeline', 'src', 'data']) cpSync(folder, `${other}/${folder}`, { recursive: true })
  const now = await totals(process.cwd(), reports, checkedAt)
  expect(differences(now, await totals(other, reports, checkedAt))).toEqual([])

  const file = `${other}/pipeline/summarize.ts`
  const code = readFileSync(file, 'utf8')
  const changed = mkdtempSync(`${tmpdir()}/changed-`)
  cpSync(other, changed, { recursive: true })
  writeFileSync(`${changed}/pipeline/summarize.ts`, code.replace('waiting: waits.length', 'waiting: waits.length + 1'))
  expect(differences(now, await totals(changed, reports, checkedAt))).toContain(`city.waiting: ${waiting(now)}, now ${waiting(now) + 1}`)
  for (const folder of [other, changed]) rmSync(folder, { recursive: true })
})

const waiting = (summary: object) => (summary as { city: { waiting: number } }).city.waiting
