import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

const exit = (command: string) =>
  spawnSync('node', ['.claude/hooks/guard.ts'], { input: JSON.stringify({ tool_input: { command } }) }).status

test.each([
  'git push origin main',
  'git push -u origin HEAD:main',
  'cd site && git -C . push origin +fix:refs/heads/main 2>&1 | tail -3',
  'bash -c "git push origin main"',
  'git push origin :main',
  'git push',
  'git push origin HEAD',
  'git push origin "$BRANCH"',
  'git push --all origin',
  'git push --force origin live',
  'git push origin refs/tags/live',
  'git push origin --tags',
  'gh api -X PATCH repos/o/r/git/refs/tags/live -f sha=abc -F force=true',
  'gh api repos/o/r/git/refs -f ref=refs/tags/live -f sha=abc',
  'gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=abc',
  'gh workflow run release.yml --ref main',
  'gh workflow run -R o/r release',
  'gh api -X POST repos/o/r/actions/workflows/release.yml/dispatches -f ref=main',
  'gh api -X POST repos/o/r/actions/workflows/12345/dispatches -f ref=main',
])('stops %s', (command) => expect(exit(command)).toBe(2))

test.each([
  'git push -u origin claude/fix-search',
  'git push origin HEAD:claude/fix-main-map 2>&1 | tail -3',
  'git fetch origin main && git merge origin/main',
  'git commit -m "Push the main number up"',
  'gh workflow run daily.yml --ref main',
  'gh api -X POST repos/o/r/actions/workflows/daily.yml/dispatches -f ref=main',
  'gh api repos/o/r/git/ref/tags/live',
])('allows %s', (command) => expect(exit(command)).toBe(0))

test('stops everything it cannot read', () => {
  expect(spawnSync('sh', ['-c', 'node .claude/hooks/guard.ts || exit 2'], { input: 'not json' }).status).toBe(2)
})
