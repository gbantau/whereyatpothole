// Stops Claude before it pushes to main, moves the live tag or starts a release. It catches slips, not someone set on getting around it.
// It doesn't tell a command from text that mentions one. For a message like that, use a file.
import { readFileSync } from 'node:fs'

const PUSH = /\bgit(?:\s+-\S+(?:\s+(?!-)(?:"[^"]*"|'[^']*'|\\.|[^\s"'\\])+)?)*\s+push\b(.*)/
const HARMLESS = /["']|\s\d?>+\s*\S+|\s-[a-z]+\b|\s--(force-with-lease|set-upstream|delete|quiet|dry-run)\b/g
const TO_CLAUDE_BRANCH = /^\s+[\w./:@]\S*(\s+([^\s:]+:)?claude\/[\w./-]+)+\s*($|\s#|[)`])/
const WRITES = /\s(-X|--method|--request)[ ="']*(POST|PUT|PATCH|DELETE)\b|\bgh\s(.*\s(-[fF]|--(raw-)?field|--input)|release\s+(create|delete)\b)|\bcurl\s(.*\s)?(-\w*d|--data|--json)/
const OWNERS = /heads\/main\b|tags\/live\b|\brelease\s.*\blive\b|\/merges\b|createCommitOnBranch|updateRef|\/pending_deployments\b/

function problem(part: string) {
  const push = PUSH.exec(part)
  if (push && !TO_CLAUDE_BRANCH.test(push[1]!.replace(HARMLESS, ''))) return 'Push only to a branch named in full: git push origin claude/<name>.'
  if (WRITES.test(part) && (OWNERS.test(part) || (part.includes('/contents/') && !part.includes('branch=claude/')))) return 'Only the owner changes main, the live tag or a release on GitHub.'
  if (/\bgh\s.*\bworkflow\s(.*\s)?run\b|\/dispatches\b/.test(part) && (part.includes('release') || !/\b(daily|dev)\.yml\b/.test(part))) return 'Only the owner starts a release. Claude may start only daily.yml and dev.yml.'
}

const { tool_input } = JSON.parse(readFileSync(0, 'utf8')) as { tool_input: { command: string } }
const found = tool_input.command.replace(/\\\n|\d?>&\d/g, ' ').split(/[;&|\n]+/).map(problem).find(Boolean)
if (found) console.error(found)
process.exitCode = found ? 2 : 0
