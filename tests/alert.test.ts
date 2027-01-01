import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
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
  const withKeys = jobs.filter((job) => /secrets\.|environment: prod/.test(job))
  expect(withKeys).toHaveLength(1)
  expect(withKeys[0]).toMatch(/^deploy:/)
  expect(withKeys[0]).not.toContain('vite')
})

// The replies go through the real jq filters in the workflow, as gh would do it.
const days = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().replace(/\.\d+/, '')
const by = (login: string, state = 'approved') => [{ state, user: { login } }]
const record = (ago: number, ...states: string[]) => ({ ago, states: states.map((state) => ({ state, creator: { login: 'owner' } })) })
const byJob = { ago: 100, states: [{ state: 'in_progress', creator: { login: 'github-actions[bot]' } }] }
const NONE = record(200)
test.each([
  ['approved, and already in main', 'abc', 'behind', by('owner'), NONE, 0],
  ['approved, and the newest on main', 'abc', 'identical', by('owner'), NONE, 0],
  ['no tag, so there is no approved code', '', 'behind', by('owner'), NONE, 1],
  ['ahead of main', 'abc', 'ahead', by('owner'), NONE, 1],
  ['beside main', 'abc', 'diverged', by('owner'), NONE, 1],
  ['GitHub does not compare it', 'abc', null, by('owner'), NONE, 1],
  ['a tag moved by hand', 'abc', 'behind', [], NONE, 1],
  ['turned down by the owner', 'abc', 'behind', by('owner', 'rejected'), NONE, 1],
  ['approved by somebody else', 'abc', 'behind', by('owners'), NONE, 1],
  ['approved long ago, and GitHub has deleted the run', 'abc', 'behind', null, record(100, 'success', 'in_progress', 'waiting'), 0],
  ['a new record, with no approval', 'abc', 'behind', [], record(1, 'in_progress'), 1],
  ['a record not yet 80 days old', 'abc', 'behind', [], record(79, 'in_progress'), 1],
  ['asked for long ago, not approved', 'abc', 'behind', null, record(100, 'waiting'), 1],
  ['turned down long ago', 'abc', 'behind', null, record(100, 'failure', 'waiting'), 1],
  ['an old record the owner did not make', 'abc', 'behind', null, byJob, 1],
  ['GitHub fails on who approved it', 'abc', 'behind', 'error', NONE, 1],
  ['GitHub fails on the list of releases', 'abc', 'behind', 'no list', NONE, 1],
  ['GitHub fails on the old record', 'abc', 'behind', [], { ago: 100, states: null }, 1],
])('the daily job runs the live tag only if the owner approved it, and it is on main: %s', (_, tag, compare, approvals, { ago, states }, code) => {
  const workflow = readFileSync('.github/workflows/daily.yml', 'utf8')
  const step = workflow.slice(workflow.indexOf('live=$(gh api'), workflow.indexOf('\n  data:\n'))
  const replies = {
    'git/matching-refs/tags/live': tag ? [{ ref: 'refs/tags/live', object: { sha: tag } }, { ref: 'refs/tags/live-old', object: { sha: 'old' } }] : [],
    'compare/main...abc': compare && { status: compare },
    'deployments?environment=release&sha=abc&per_page=100': [{ id: 7, created_at: days(ago) }],
    'deployments/7/statuses': states,
    // Only a run of release.yml on main, for the tag's own commit, has approvals to show.
    'actions/workflows/release.yml/runs?branch=main&head_sha=abc&per_page=100': approvals !== 'no list' && { workflow_runs: approvals ? [{ id: 1 }] : [] },
    'actions/runs/1/approvals': Array.isArray(approvals) && approvals,
  }
  const cases = Object.entries(replies).filter(([, reply]) => reply).map(([path, reply]) => `'repos/owner/b/${path}') echo '${JSON.stringify(reply)}' ;;`)
  // When GitHub fails, gh prints the error where the answer would be.
  const gh = `gh() { local reply; reply=$(case "$2" in ${cases.join('\n')} *) exit 1 ;; esac) || { echo '{"message":"Server Error in_progress approved"}'; return 1; }; jq -r "$4" <<< "$reply"; }`
  const env = { ...process.env, GITHUB_OUTPUT: '/dev/null', GITHUB_REPOSITORY: 'owner/b', GITHUB_REPOSITORY_OWNER: 'owner' }
  expect(spawnSync('bash', ['-ec', `${gh}\n${step}`], { env }).status).toBe(code)
})

test('accepting held numbers waits for the owner\'s approval, and an ordinary run does not', () => {
  const jobs = readFileSync('.github/workflows/daily.yml', 'utf8').split('\njobs:\n')[1]!.split(/\n(?=  [a-z]+:\n)/)
  const accepting = jobs.filter((job) => job.includes('inputs.'))
  expect(accepting).toHaveLength(1)
  expect(accepting[0]).toContain("\n    environment: { name: \"${{ inputs.accept && 'release' || '' }}\", deployment: false }")
  expect(accepting[0]).toContain("{ ACCEPT_REASON: \"${{ inputs.accept && inputs.reason || '' }}\" }\n")
})

test.each([
  ['the live numbers', '{"check":{"total":7}}', 0, '', 'live'],
  ['an error', '', 22, '', 'stopped'],
  ['a web page', '<!doctype html>', 0, '', 'stopped'],
  ['nothing, as for a redirect', '', 0, '', 'stopped'],
  ['no totals', '{"check":{}}', 0, '', 'stopped'],
  // So a fix can go out after the site was taken down.
  ['an error, in a run the owner accepted', '', 22, 'The site is down', 'saved'],
  ['a web page, in a run the owner accepted', '<!doctype html>', 0, 'The site is down', 'saved'],
])('odd changes are judged against the live site: it answers with %s', (_, reply, status, reason, judgedBy) => {
  const data = readFileSync('.github/workflows/daily.yml', 'utf8').split('\n  data:\n')[1]!.split('\n  build:\n')[0]!
  const step = data.slice(data.indexOf("- run: | # odd changes")).split('\n').slice(1, 3).join('\n')
  const folder = mkdtempSync(`${tmpdir()}/judge-`)
  mkdirSync(`${folder}/public/data`, { recursive: true })
  writeFileSync(`${folder}/public/data/summary.json`, 'saved')
  const standIns = `curl() { [[ "$*" == *" https://whereyatpothole.org/data/summary.json?run=1 "* ]] || return 3; [ ${status} = 0 ] || return ${status}; echo '${reply}' > "\${@: -1}"; }
    node() { [ "$1" = pipeline/run.ts ] && cat public/data/summary.json; }`
  const run = spawnSync('bash', ['-ec', `${standIns}\n${step}`], { cwd: folder, encoding: 'utf8', env: { ...process.env, GITHUB_RUN_ID: '1', ACCEPT_REASON: reason } })
  expect(run.status === 0 ? (run.stdout.includes('saved') ? 'saved' : 'live') : 'stopped').toBe(judgedBy)
  if (judgedBy === 'live') expect(run.stdout).toContain(reply)
  rmSync(folder, { recursive: true })
})

test('the site is built with the files this run checked, not with what is on the data branch', () => {
  const [data, build] = readFileSync('.github/workflows/daily.yml', 'utf8').split('\n  deploy:\n')[0]!.split('\n  build:\n') as [string, string]
  const upload = data.indexOf('{ name: data, path: "public/data/reports.json\\npublic/data/history.json\\npublic/data/summary.json", ')
  expect(upload).toBeGreaterThan(data.indexOf('HEAD:data'))
  expect(build).toContain('{ name: data, path: public/data }')
  expect(build).not.toMatch(/ref: data|saved/)
})

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format()
test.each([
  ['the new data and code', TODAY, TODAY, 'echo abc', 0],
  ['yesterday\'s data', TODAY, '2026-01-01', 'echo abc', 1],
  ['the code from before the release', TODAY, TODAY, 'echo old', 1],
  ['a web page where the commit should be', TODAY, TODAY, 'echo "<!doctype html>"', 1],
  ['no commit at all', TODAY, TODAY, 'return 22', 1],
  ['the new code, but with old data in the build', '2026-01-01', '2026-01-01', 'echo abc', 1],
])('a deploy passes only when the live site shows today\'s data and the approved code: %s', (_, built, live, commit, code) => {
  const workflow = readFileSync('.github/workflows/daily.yml', 'utf8')
  expect(workflow.split('\n  deploy:\n')[0]).toContain('          git rev-parse HEAD > dist/commit.txt\n')
  const step = workflow.split('the approved code\n        run: |\n')[1]!.split('\n  report:\n')[0]
  const folder = mkdtempSync(`${tmpdir()}/live-`)
  mkdirSync(`${folder}/dist/data`, { recursive: true })
  writeFileSync(`${folder}/dist/data/summary.json`, JSON.stringify({ checkedAt: built }))
  const standIns = `sleep() { :; }; git() { echo abc; }; curl() { case "$*" in *data/summary.json*) echo '{"checkedAt":"${live}"}' ;; *commit.txt*) ${commit} ;; esac; }`
  expect(spawnSync('bash', ['-ec', `${standIns}\n${step}`], { cwd: folder, env: { ...process.env, GITHUB_RUN_ID: '1' } }).status).toBe(code)
  rmSync(folder, { recursive: true })
})

test('dev never has the key or the data while it builds, and only dev.yml publishes main', () => {
  const [build, deploy] = readFileSync('.github/workflows/dev.yml', 'utf8').split('\n  deploy:\n')
  expect(build).not.toMatch(/secrets\.|environment:|pipeline/)
  expect(deploy).toContain('deploy --env dev')
  expect(readFileSync('.github/workflows/daily.yml', 'utf8')).not.toContain('--env dev')
})
