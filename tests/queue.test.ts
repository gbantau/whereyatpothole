import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const [before, queue] = readFileSync('.github/workflows/dev.yml', 'utf8').split('\n  queue:\n') as [string, string]

test.each([
  ['a page', 'echo docs/spec.md; echo src/map.ts', 'started', 0],
  ['the city data code', 'echo pipeline/clean.ts', 'started', 0],
  ['a library', 'echo package-lock.json', 'started', 0],
  ['only docs, tests and the beta', 'echo docs/spec.md; echo tests/src/a.ts; echo beta/es.json', '', 0],
  ['nothing', 'true', '', 0],
  ['GitHub does not answer', 'return 1', '', 1],
])('a merge starts a release only when visitors would get something new: %s', (_, files, out, code) => {
  const gh = `gh() { case "$*" in 'api repos/a/b/compare/live...abc --jq '*) ${files} ;; 'workflow run release.yml -R a/b --ref main') echo started ;; *) return 1 ;; esac; }`
  const run = spawnSync('bash', ['-ec', `${gh}\n${queue.split('        run: |\n')[1]}`], { encoding: 'utf8', env: { ...process.env, GITHUB_REPOSITORY: 'a/b', GITHUB_SHA: 'abc' } })
  expect([run.stdout.trim(), run.status]).toEqual([out, code])
})

test('only a merge starts one, only after dev is published, and the job that starts it holds no key', () => {
  expect(queue).toContain("    if: github.event_name == 'push'\n    needs: deploy\n")
  expect(queue).not.toMatch(/secrets\.|environment:/)
  expect(before).not.toContain('actions: write')
})
