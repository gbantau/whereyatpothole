import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Anyone may open an issue on a public repository. One with the alert's title must not stop the real alert.
test('only an issue the daily job opened can hold back its failure alert', () => {
  const workflow = readFileSync('.github/workflows/daily.yml', 'utf8')
  const searches = workflow.split('\n').filter((line) => line.includes('gh issue list'))
  expect(searches).toHaveLength(1)
  expect(searches[0]).toContain('--app github-actions ')
})

test('the Cloudflare key is never on the machine that builds the site, and only code on main is deployed', () => {
  const workflow = readFileSync('.github/workflows/daily.yml', 'utf8')
  const jobs = workflow.split(/\n  (?=[a-z]+:\n)/)
  const withKeys = jobs.filter((job) => /secrets\.|environment:/.test(job))
  expect(withKeys).toHaveLength(1)
  expect(withKeys[0]).toMatch(/^deploy:/)
  expect(withKeys[0]).not.toContain('vite')
  expect(jobs.find((job) => job.startsWith('code:'))).toContain('/compare/main...$live')
})
