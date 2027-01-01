import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'
import { differences, notCompared, ownersFiles, totals } from './merge-check.ts'
import type { Reports } from '../src/data.ts'

const { reports, checkedAt } = JSON.parse(readFileSync('tests/fixtures/reports.json', 'utf8')) as Reports

test('names the files only the owner merges, and no others', () => {
  const owners = ['.github/workflows/ci.yml', '.github/dependabot.yml', '.claude/agents/qa.md', '.claude/hooks/guard.ts', 'CLAUDE.md', 'docs/agents.md', 'docs/security.md', 'docs/morning-task.md', 'package.json', 'package-lock.json', '.npmrc',
    'pipeline/clean.ts', 'data/city-counts.json', 'src/data.ts', 'src/search.ts', 'vite.config.ts', 'tsconfig.json', 'beta/vite.config.ts', 'scripts/owner/serve.ts', 'public/_headers', 'public/_redirects', 'wrangler.jsonc', 'beta/worker.ts', 'scripts/timer.js', 'scripts/size.ts', 'tests/merge-check.ts']
  const claudes = ['src/map.ts', 'src/pages/score.ts', 'src/strings/en.json', 'src/style.css', 'docs/data.md', 'tests/clean.test.ts', 'beta/es.json', '.github/pull_request_template.md', '.github/ISSUE_TEMPLATE/idea.yml', 'README.md', 'index.html', '']
  expect(ownersFiles([...owners, ...claudes])).toEqual(owners)
  // These don't exist yet, but a tool would pick them up if they did.
  const unexpected = ['src/CLAUDE.md', 'src/CLAUDE.local.md', 'src/claude.md', 'src/.claude/settings.json', '.mcp.json', '.env', '.github/actions/setup/action.yml', 'wrangler.json', 'npm-shrinkwrap.json', 'vite.config.js', '.github/workflows/two\nlines.yml']
  expect(ownersFiles(unexpected)).toEqual(unexpected)
  // A file that moved would otherwise drop off the list without a word.
  for (const file of owners) expect(existsSync(file), file).toBe(true)
})

test('the daily job runs no code the owner doesn\'t merge', () => {
  const seen = new Set(readdirSync('pipeline').map((file) => `pipeline/${file}`))
  for (const file of seen) {
    if (!file.endsWith('.ts')) continue
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/^(?:import|export) (?!type ).*from '(\.[^']+)'/gm)) seen.add(join(dirname(file), path!))
  }
  expect(seen).toContain('src/search.ts')
  expect(ownersFiles([...seen])).toEqual([...seen])
})

test('lists every number that is new, gone or different, and nothing else', () => {
  const before = { city: { open: 5, fixed: 2 }, zero: null, list: [1, 2] }
  expect(differences(before, structuredClone(before))).toEqual([])
  expect(differences(before, { city: { open: 6 }, zero: '2030-01-01', list: [1, 2, 3] })).toEqual([
    'city.open: 5, now 6', 'city.fixed: 2, now gone', 'zero: null, now 2030-01-01', 'list.2: not there, now 3',
  ])
})

test('says which files it can\'t compare', () => {
  expect(notCompared(['pipeline/clean.ts', 'pipeline/run.ts', 'pipeline/summarize.ts', 'data/places.json', 'data/streets.json', 'data/city-counts.json', 'src/search.ts', 'src/map.ts', ''])).toEqual(['pipeline/clean.ts', 'pipeline/run.ts', 'data/places.json', 'data/streets.json', 'data/city-counts.json', 'src/search.ts'])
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
