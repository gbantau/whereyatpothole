// Stops Claude before it pushes to main, moves the live tag or starts a release. It catches slips, not someone set on getting around it.
import { readFileSync } from 'node:fs'

const OWNERS = /^(refs\/)?(heads\/|tags\/)?(main|live)$/
const UNCLEAR = /^$|^HEAD|^@|[$*`{]/

function problem(part: string) {
  const push = /\bgit(?:\s+(?:-[cC]|--git-dir|--work-tree)\s+\S+|\s+-\S+)*\s+push\b(.*)/.exec(part)
  if (push) {
    const args = push[1]!.replace(/\s(-o|--push-option)\s+\S+/g, '').split(/\s+/).filter(Boolean)
    if (args.some((arg) => /^--(all|branches|mirror|tags|follow-tags)$/.test(arg))) return 'That push could include main or the live tag.'
    const targets = args.filter((arg) => !arg.startsWith('-')).slice(1).map((ref) => ref.replace(/^\+/, '').split(':').at(-1)!)
    if (targets.some((target) => OWNERS.test(target))) return 'Never push to main or move the live tag.'
    if (!targets.length || targets.some((target) => UNCLEAR.test(target))) return 'Name the branch: git push origin <branch>.'
  }
  if (!/\b(gh|curl)\s/.test(part)) return
  const writes = /\s(-X|--method|--request)[ =]*(POST|PUT|PATCH|DELETE)\b|\bgh\s.*\s(-[fF]|--(raw-)?field|--input)|\bcurl\s.*\s(-\w*d|--data|--json)/.test(part)
  const main = /heads\/main\b|\/merges\b.*\bbase=main\b|\bbase=main\b.*\/merges\b|createCommitOnBranch|updateRef/.test(part) || (part.includes('/contents/') && !/\bbranch=(?!main\b)/.test(part))
  if (writes && (main || /tags\/live\b/.test(part))) return 'Never change main or the live tag through GitHub\'s API.'
  if (writes && part.includes('/pending_deployments')) return 'Only the owner approves a release.'
  if (/\bworkflow\s(.*\s)?run\b|\/dispatches\b/.test(part) && (/\brelease\b/.test(part) || !/\bdaily\b/.test(part))) return 'Only the owner starts a release. Claude may start only daily.yml.'
}

const { tool_input } = JSON.parse(readFileSync(0, 'utf8')) as { tool_input: { command: string } }
const text = tool_input.command
  .replace(/\\\n/g, ' ')
  .replace(/<<-?\s*(['"]?)(\w+)\1(.*)\n(?:[\s\S]*?\n)?\s*\2(?!\w)/g, '$3\n') // text in a heredoc is not a command
  .replace(/\b(?:ba|z)?sh\s+-\w*c\s+(['"])([\s\S]*?)\1/g, '; $2 ;')
const parts = [text, ...[...text.matchAll(/\$\(([^()]*)\)/g)].map((match) => match[1]!)].flatMap((command) =>
  command
    // Quoted text is one word, and a comment is nothing.
    .replace(/"((?:\\.|[^"\\])*)"|'([^']*)'|(?<!\S)#.*/g, (_, double, single) => (double ?? single ?? '').replace(/[\s;&|()<>]+/g, '_'))
    .replace(/\\\s/g, '_')
    .replace(/[()]/g, '')
    .replace(/\d?>+\s*(&\d|\S+)/g, ' ')
    .split(/[;&|\n]+/))
const found = parts.map(problem).find(Boolean)
if (found) {
  console.error(found)
  process.exitCode = 2
}
