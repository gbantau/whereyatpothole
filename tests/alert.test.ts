import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Anyone may open an issue on a public repository. One with the alert's title must not stop the real alert.
test('only an issue the daily job opened can hold back its failure alert', () => {
  const workflow = readFileSync('.github/workflows/daily.yml', 'utf8')
  const searches = workflow.split('\n').filter((line) => line.includes('gh issue list'))
  expect(searches).toHaveLength(1)
  expect(searches[0]).toContain('--app github-actions ')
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
