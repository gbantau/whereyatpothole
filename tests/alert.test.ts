import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// An open issue, ours or a stranger's, must never hold back the alert for a new failure.
test('a failed run opens an issue every time', () => {
  const report = readFileSync('.github/workflows/daily.yml', 'utf8').split('\n  report:\n')[1]!
  expect(report).toContain('    needs: [code, data, build, deploy]\n')
  expect(report).toContain("    if: ${{ always() && (contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled')) }}\n")
  // The stand-in says an issue is already open, and counts how many it is asked to create.
  const gh = 'gh() { case "$*" in "issue create "*) echo created ;; *) echo 1 ;; esac; }'
  const run = spawnSync('bash', ['-ec', `${gh}\n${report.split('        run: |\n')[1]}`], { encoding: 'utf8' })
  expect([run.status, run.stdout]).toEqual([0, 'created\n'])
})

test('the Cloudflare key is never on the machine that builds the site', () => {
  const workflow = readFileSync('.github/workflows/daily.yml', 'utf8')
  const jobs = workflow.split(/\n  (?=[a-z]+:\n)/)
  const withKeys = jobs.filter((job) => /secrets\.|environment:/.test(job))
  expect(withKeys).toHaveLength(1)
  expect(withKeys[0]).toMatch(/^deploy:/)
  expect(withKeys[0]).not.toContain('vite')
})

const APPROVED = 'echo success; echo in_progress; echo waiting'
test.each([
  ['', 'false', 'false', 0], // no release yet, so nothing is deployed
  ['abc', 'echo behind', APPROVED, 0],
  ['abc', 'echo identical', 'echo in_progress; echo waiting', 0], // the release job is still running
  ['abc', 'echo ahead', APPROVED, 1], ['abc', 'echo diverged', APPROVED, 1], ['abc', 'false', APPROVED, 1],
  ['abc', 'echo behind', 'echo waiting', 1], // asked for, not approved
  ['abc', 'echo behind', 'echo failure; echo waiting', 1], // turned down
  ['abc', 'echo behind', 'true', 1], // the tag was moved by hand
  ['abc', 'echo behind', 'false', 1],
])('only approved code on main is deployed: tag "%s", %s, %s', (tag, compare, states, code) => {
  const workflow = readFileSync('.github/workflows/daily.yml', 'utf8')
  const step = workflow.slice(workflow.indexOf('live=$(gh api'), workflow.indexOf('\n  data:\n'))
  // Only a deployment to `release`, of the tag's own commit, has states to show.
  const gh = `gh() { case "$2" in *matching-refs*) echo ${tag} ;; *compare/main...abc) ${compare} ;;
    *'deployments?environment=release&sha=abc&'*) echo 1 ;; *deployments/1/statuses) ${states} ;; esac; }`
  const env = { ...process.env, GITHUB_OUTPUT: '/dev/null', GITHUB_REPOSITORY: 'a/b' }
  expect(spawnSync('bash', ['-ec', `${gh}\n${step}`], { env }).status).toBe(code)
})

test('dev never has the key or the data while it builds, and only dev.yml publishes main', () => {
  const [build, deploy] = readFileSync('.github/workflows/dev.yml', 'utf8').split('\n  deploy:\n')
  expect(build).not.toMatch(/secrets\.|environment:|pipeline/)
  expect(deploy).toContain('deploy --env dev')
  expect(readFileSync('.github/workflows/daily.yml', 'utf8')).not.toContain('--env dev')
})
