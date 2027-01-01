// Fails when the code we write by hand passes the cap in CLAUDE.md. Only the owner may raise it.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const TOTAL = 2900
const PER_FILE = 300
const NOT_CODE = /^(tests|beta|design|docs|data|\.claude\/agents|scripts\/owner)\/|\.(md|woff2|png|svg|webp|txt)$|^(LICENSE|package-lock\.json|node_modules)$/

const sizes = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n')
  .filter((file) => !NOT_CODE.test(file) && existsSync(file))
  .map((file) => ({ file, lines: readFileSync(file, 'utf8').trimEnd().split('\n').length }))
const total = sizes.reduce((sum, { lines }) => sum + lines, 0)
const tooLong = sizes.filter(({ lines }) => lines > PER_FILE)

console.log(`${total} of ${TOTAL} lines`)
for (const { file, lines } of tooLong) console.error(`${file} has ${lines} lines. The limit is ${PER_FILE}.`)
if (total > TOTAL || tooLong.length) process.exit(1)
