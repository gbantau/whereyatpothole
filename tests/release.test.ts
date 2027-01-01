import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const workflow = readFileSync('.github/workflows/release.yml', 'utf8')

test.each([
  ['the answer about approval is empty', 'true', 'echo 1', 'echo abc', 1],
  ['approval is on and dev published this commit', 'echo 1', 'echo 1', 'echo abc', 0],
  ['nobody has to approve', 'echo 0', 'echo 1', 'echo abc', 1],
  ['dev never published this commit', 'echo 1', 'echo 0', 'echo abc', 1],
  ['the answer about dev is empty', 'echo 1', 'true', 'echo abc', 1],
  ['GitHub does not answer about approval', 'return 1', 'echo 1', 'echo abc', 1],
  ['GitHub does not answer about dev', 'echo 1', 'return 1', 'echo abc', 1],
  ['the change was taken back, or main moved on', 'echo 1', 'echo 1', 'echo def', 1],
  ['GitHub does not answer about main', 'echo 1', 'echo 1', 'return 1', 1],
])('a release goes on only when it should: %s', (_, rules, tried, newest, code) => {
  const first = workflow.split('        run: |\n')[1]!.split('      - name: ')[0]
  // Only a good run of dev.yml, on main, for this very commit, counts.
  const gh = `gh() { case "$2" in repos/a/b/environments/release) ${rules} ;;
    'repos/a/b/actions/workflows/dev.yml/runs?branch=main&head_sha=abc&status=success') ${tried} ;;
    repos/a/b/git/ref/heads/main) ${newest} ;; *) return 1 ;; esac; }`
  const env = { ...process.env, GITHUB_REPOSITORY: 'a/b', GITHUB_SHA: 'abc' }
  expect(spawnSync('bash', ['-ec', `${gh}\n${first}`], { env }).status).toBe(code)
})

test('both checks come before the live tag moves, and only one release waits at a time', () => {
  expect(workflow.indexOf('$tried')).toBeLessThan(workflow.indexOf('refs/tags/live'))
  expect(workflow).toContain('\n  group: release\n  cancel-in-progress: true\n')
})
