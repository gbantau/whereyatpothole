// Stops Claude before it pushes to main, moves the live tag, starts a release or accepts held numbers. It catches slips, not tricks, and also stops text that mentions one. Anything thrown here stops the command, as .claude/settings.json sets it up.
import { readFileSync } from 'node:fs'

const PUSH = /\bgit(?:\s+-\S+(?:\s+(?!-)(?:"[^"]*"|'[^']*'|\\.|[^\s"'\\])+)?)*\s+push\b(.*)/
const TO_CLAUDE_BRANCH = /^\s+[\w./:@]\S*(\s+([^\s:]+:)?claude\/[\w./-]+)+\s*($|\s#|[)`])/
const WRITES = /\s(-X|--method|--request)[ ="']*(POST|PUT|PATCH|DELETE)\b|\bgh\s(.*\s(-[fF]|--(raw-)?field|--input)|release\s+(create|delete)\b)|\bcurl\s(.*\s)?(-\w*d|--data|--json)/
const OWNERS = /heads\/main\b|tags\/live\b|\brelease\s.*\blive\b|\/merges\b|createCommitOnBranch|updateRef|\/pending_deployments\b/

function check(part: string) {
  const push = PUSH.exec(part)
  if (push && !TO_CLAUDE_BRANCH.test(push[1]!.replace(/["']|\s\d?>+\s*\S+|\s-[a-z]+\b|\s--(force-with-lease|set-upstream|delete|quiet|dry-run)\b/g, ''))) throw 'Push only to a branch named in full: git push origin claude/<name>.'
  if (WRITES.test(part) && (OWNERS.test(part) || (part.includes('/contents/') && !part.includes('branch=claude/')))) throw 'Only the owner changes main, the live tag or a release on GitHub.'
  if (/\bgh\s.*\b(workflow\s(.*\s)?run|run\s(.*\s)?rerun)\b|\/(dispatches|rerun)\b/.test(part) && (/release|rerun|--(input|json)\b|@/.test(part) || !/\b(daily|dev)\.yml\b/.test(part) || /accept(?!: ?application\/)/i.test(tool_input.command))) throw 'Only the owner starts a release or accepts held numbers. Claude may start only daily.yml and dev.yml, with nothing but --ref main, and never re-run an old run.'
}

const { tool_input } = JSON.parse(readFileSync(0, 'utf8')) as { tool_input: { command: string } }
tool_input.command.replace(/\\\n|\d?>&\d/g, ' ').split(/[;&|\n]+/).forEach(check)
