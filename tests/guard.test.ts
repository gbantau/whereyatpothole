import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// The hook exactly as Claude Code runs it.
const { hooks } = JSON.parse(readFileSync('.claude/settings.json', 'utf8')) as { hooks: { PreToolUse: { hooks: { command: string }[] }[] } }
const run = (input: string) =>
  spawnSync('sh', ['-c', hooks.PreToolUse[0]!.hooks[0]!.command], { input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: process.cwd() } })
const exit = (command: string) => run(JSON.stringify({ tool_input: { command } })).status

test.each([
  'git push origin main',
  'git push -u origin HEAD:main',
  'cd site && git -C . push origin +fix:refs/heads/main 2>&1 | tail -3',
  'bash -c "git push origin main"',
  'git push origin :main',
  'git -C "/Users/x/Where Yat Pothole" push origin main',
  'git -C /Users/x/Where\\ Yat\\ Pothole push',
  'git --work-tree /x push origin main',
  "cat > x <<'E'\nit's text\nE\ngit push origin main",
  "# don't wait\ngit push origin HEAD:main\n# that's all",
  'out="$(git push origin HEAD:main 2>&1)"; echo "$out"',
  "git status # don't forget\ngit push origin HEAD:main\necho 'done'",
  'echo "pushed: $(git push origin HEAD:main 2>&1)"',
  'out="$(cd "$PWD" && git push origin HEAD:main 2>&1)"',
  'gh pr comment 1 -b "ok\n## QA result" ; git push origin main',
  'git commit -m "Fix #12" && git push origin main',
  'git push',
  'git push origin claude/fix-search main',
  'git push origin "claude/fix-search" main',
  'git push -u origin "claude/fix-search" "HEAD:main"',
  'git push origin claude/fix-search "main"',
  'git push origin claude/fix-search "$BRANCH"',
  "git push origin 'claude/fix-search' --tags",
  'git push origin claude/fix-search 2>&1 main',
  'git push --tags origin claude/fix-search',
  'git push origin -u',
  'gh release create live --target main',
  `curl -d '{"base":"main"}' https://api.github.com/repos/o/r/merges`,
  'git push origin claude/fix-search:main',
  'git push origin claude/fix-search --tags',
  'out="$(cd "$(git rev-parse --show-toplevel)" && git push origin main)"',
  'eval "git push origin main"',
  'git push -o ci.skip origin',
  'git push origin HEAD',
  'git push origin "$BRANCH"',
  'git push --all origin',
  'git push --force origin live',
  'git push origin refs/tags/live',
  'git push origin --tags',
  'gh api -X PATCH repos/o/r/git/refs/tags/live -f sha=abc -F force=true',
  'gh api repos/o/r/git/refs -f ref=refs/tags/live -f sha=abc',
  'gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=abc',
  'gh api repos/o/r/contents/a -X PUT -f message=x -f content=x',
  'gh api repos/o/r/contents/a -X PUT -f branch=main -f content=x',
  'gh api -X POST repos/o/r/merges -f base=main -f head=x',
  'gh api graphql -f query="mutation { createCommitOnBranch(input: {}) { clientMutationId } }"',
  'gh api -X POST repos/o/r/actions/runs/1/pending_deployments -f state=approved',
  'gh workflow run release.yml --ref main',
  'gh workflow -R o/r run release.yml',
  'gh workflow run -R o/r release',
  'gh api -X POST repos/o/r/actions/workflows/release.yml/dispatches -f ref=main',
  'gh api -X POST repos/o/r/actions/workflows/12345/dispatches -f ref=main',
  'gh workflow run daily.yml -f accept=true -f reason=x',
  'gh workflow run daily.yml --ref main --field "accept=true"',
  'gh workflow run daily.yml -f Accept=true',
  `gh api -X POST repos/o/r/actions/workflows/daily.yml/dispatches -f ref=main -F 'inputs[accept]=true'`,
  `curl -d '{"ref":"main","inputs":{"accept":true}}' https://api.github.com/repos/o/r/actions/workflows/daily.yml/dispatches`,
  `echo '{"accept":true}' | gh workflow run daily.yml --json`,
  'gh api -X POST repos/o/r/actions/workflows/daily.yml/dispatches --input body.json',
  'curl -d @body.json https://api.github.com/repos/o/r/actions/workflows/daily.yml/dispatches',
])('stops %s', (command) => expect(exit(command)).toBe(2))

test.each([
  'git push -u origin claude/fix-search',
  'git push origin HEAD:claude/fix-main-map 2>&1 | tail -3',
  "git push origin claude/fix-search # don't push main",
  'git -C "/Users/x/Where Yat Pothole" push --force-with-lease origin "claude/fix-search"',
  'out="$(git push origin claude/fix-search)"',
  'curl -fsSL https://api.github.com/repos/o/r/contents/README.md',
  'git fetch origin main && git merge origin/main',
  'git stash push',
  'git push origin --delete claude/fix-search',
  'git push --quiet origin claude/fix-search > /dev/null',
  'git commit -m "Push the main number up"',
  'git commit -m "Make the workflow run hourly" && git push origin claude/fix-search',
  'gh api repos/o/r/pulls -f base=main -f head=claude/fix-search',
  'gh api -X PUT repos/o/r/contents/a -f branch=claude/fix-search',
  'gh workflow run daily.yml --ref main',
  'gh workflow run dev.yml',
  'gh api -X POST repos/o/r/actions/workflows/daily.yml/dispatches -f ref=main',
  'gh api -X POST -H "Accept: application/vnd.github+json" repos/o/r/actions/workflows/daily.yml/dispatches -f ref=main',
  'gh workflow run daily.yml --ref main && gh run list --workflow daily.yml --json status',
  'git commit -m "Say why the owner can accept held numbers"',
  'gh api repos/o/r/git/ref/tags/live',
])('allows %s', (command) => expect(exit(command)).toBe(0))

test('stops everything it cannot read, and says why it stopped a push', () => {
  expect(run('not json').status).toBe(2)
  expect(run(JSON.stringify({ tool_input: { command: 'git push' } })).stderr).toContain('Push only to a branch named in full')
})
