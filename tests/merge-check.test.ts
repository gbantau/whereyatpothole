import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { expect, test } from 'vitest'
import { differences, notCompared, ownersFiles, totals } from './merge-check.ts'
import type { Reports } from '../src/data.ts'

const { reports, checkedAt } = JSON.parse(readFileSync('tests/fixtures/reports.json', 'utf8')) as Reports

test('names the files only the owner merges, and no others', () => {
  const owners = ['.github/workflows/ci.yml', '.github/dependabot.yml', '.claude/agents/qa.md', '.claude/hooks/guard.ts', 'CLAUDE.md', 'docs/agents.md', 'docs/security.md', 'docs/morning-task.md', 'package.json', 'package-lock.json', '.npmrc',
    'pipeline/clean.ts', 'data/city-counts.json', 'src/data.ts', 'public/_headers', 'public/_redirects', 'wrangler.jsonc', 'beta/worker.ts', 'scripts/timer.js', 'scripts/size.ts', 'tests/merge-check.ts']
  const claudes = ['src/map.ts', 'src/pages/score.ts', 'src/strings/en.json', 'src/style.css', 'docs/data.md', 'tests/clean.test.ts', 'beta/es.json', '.github/pull_request_template.md', 'README.md', '']
  expect(ownersFiles([...owners, ...claudes])).toEqual(owners)
  // Claude reads one in any folder as instructions.
  expect(ownersFiles(['src/CLAUDE.md'])).toHaveLength(1)
  // A file that moved would otherwise drop off the list without a word.
  for (const file of owners) expect(existsSync(file), file).toBe(true)
})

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
