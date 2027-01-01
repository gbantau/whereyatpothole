// Runs on every pull request and puts a warning on it for what the owner should see before it merges. It never fails the check.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import type { Report } from '../pipeline/clean.ts'

const git = (...command: string[]) => execFileSync('git', command, { encoding: 'utf8', maxBuffer: 1e9 })

/** Every total the daily job would publish from these clean reports, with the code in a folder. */
export async function totals(folder: string, reports: Report[], checkedAt: string): Promise<object> {
  const { summarize } = await import(`${folder}/pipeline/summarize.ts`) as typeof import('../pipeline/summarize.ts')
  const { weeklyGoals } = JSON.parse(readFileSync(`${folder}/data/city-counts.json`, 'utf8')) as { weeklyGoals: { from: string }[] }
  return summarize(reports, checkedAt, weeklyGoals[0]!.from)
}

const flat = (value: unknown, name = ''): [string, unknown][] =>
  value !== null && typeof value === 'object' ? Object.entries(value).flatMap(([key, inner]) => flat(inner, name ? `${name}.${key}` : key)) : [[name, value]]

/** Each number that is new, gone or different, like "city.fixed: 380, now 381". */
export function differences(before: object, after: object) {
  const [old, now] = [new Map(flat(before)), new Map(flat(after))]
  return [...new Set([...old.keys(), ...now.keys()])].filter((name) => old.get(name) !== now.get(name))
    .map((name) => `${name}: ${old.has(name) ? old.get(name) : 'not there'}, now ${now.has(name) ? now.get(name) : 'gone'}`)
}

/** Files only the owner merges, after the security officer reads them. Keep it the same as "Who decides" in docs/agents.md. Anything new at the top of the repository or in a hidden folder counts. */
const OWNERS = new RegExp(`^(${[
  '(?!(README|SECURITY)\\.md$|LICENSE$|index\\.html$)[^/]+', '(?!\\.github/(ISSUE_TEMPLATE/|pull_request_template\\.md$))(.*/)?\\.[^/]+(/.*)?', '(.*/)?CLAUDE[^/]*\\.md',
  'docs/(agents|security|morning-task)\\.md', 'pipeline/.*', 'data/.*', 'src/(data|search)\\.ts', 'public/_(headers|redirects)', 'beta/(worker|vite\\.config)\\.ts', 'scripts/.*', 'tests/merge-check\\.ts',
].join('|')})$`, 'is')
export const ownersFiles = (files: string[]) => files.filter((file) => OWNERS.test(file))

const warn = (title: string, lines: string[]) =>
  console.log(`::warning title=${title}::${lines.join('\n').replaceAll('%', '%25').replaceAll('\n', '%0A')}`)

/** Files whose numbers the daily totals don't show: what cleans the city's raw data, which never comes here, its spelling match in `src/search.ts`, and the counts and lists in `data/`. */
export const notCompared = (files: string[]) => files.filter((file) => /^(pipeline\/(?!summarize\.ts$)|data\/|src\/search\.ts$)/.test(file))

async function numbersChanged(files: string[]) {
  const skipped = notCompared(files)
  if (skipped.length) warn('Numbers changed', ['The daily totals don\'t show what these files change, so the owner merges this:', ...skipped])
  const old = mkdtempSync(`${tmpdir()}/main-`)
  execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['archive', 'HEAD^1', 'pipeline', 'src', 'data'], { maxBuffer: 1e9 }) })
  git('fetch', '-q', '--depth', '1', 'origin', 'data')
  const [history, recent] = ['history', 'reports'].map((name) => JSON.parse(git('show', `FETCH_HEAD:${name}.json`)) as { checkedAt: string; reports: Report[] })
  // The same reports the daily job counts: every one open, or made or closed since 2022.
  const reports = [...history!.reports, ...recent!.reports]
    .filter(({ status, created, closed }) => status === 'open' || created >= '2022-01-01' || (closed ?? '') >= '2022-01-01')
  const [before, after] = [await totals(old, reports, recent!.checkedAt), await totals(process.cwd(), reports, recent!.checkedAt)]
  const changed = differences(before, after)
  console.log(`Numbers changed: ${changed.length || 'none'} of the daily totals, from ${reports.length} saved reports${skipped.length ? '. Not everything was compared' : ''}`)
  if (changed.length) warn('Numbers changed', [`${changed.length} published numbers differ with this change. The owner merges it.`, ...changed])
}

if (import.meta.main) {
  // A file moved away counts under its old name too. With -z, names with accents come as they are.
  const files = git('diff', '-z', '--name-only', '--no-renames', 'HEAD^1', 'HEAD').split('\0')
  const owners = ownersFiles(files)
  console.log(`Owner merges: ${owners.length || 'none'} of the files`)
  if (owners.length) warn('Owner merges', ['This needs the security officer (.claude/agents/security-officer.md), then the owner merges it, because it touches:', ...owners])
  await numbersChanged(files).catch((error: Error) => warn('Numbers changed', [`Could not compare them, so the owner merges this. ${error.message}`]))
}
