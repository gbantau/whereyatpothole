import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'

// Runs the real command, because the first version of its pattern worked on Linux but not on a Mac.
test.each([
  ['main.textContent = words.name', 0],
  ['<script type="module" src="/src/main.ts"></script>', 0],
  ['main.innerHTML = name', 1],
  ['main.outerHTML = name', 1],
  ['main.insertAdjacentHTML("beforeend", name)', 1],
  ['document.write(name)', 1],
  ['window.eval(name)', 1],
  ['new Function(name)', 1],
  ['<script>go()</script>', 1],
  ['<script type="module">go()</script>', 1],
  ['<SCRIPT>go()</SCRIPT>', 1],
  ['<p style="color: red">', 1],
  ['<img src=x onerror=alert(1)>', 1],
])('banned-code search: %s', (code, exit) => {
  const folder = mkdtempSync(join(tmpdir(), 'banned-'))
  execFileSync('git', ['init', '-q'], { cwd: folder })
  copyFileSync('package.json', join(folder, 'package.json'))
  mkdirSync(join(folder, 'src'))
  writeFileSync(join(folder, 'src/code.ts'), code)
  expect(spawnSync('npm', ['run', 'banned'], { cwd: folder }).status).toBe(exit)
})
