// The Feedback button and its box. Only the beta is built with it. Its words are here, not in en.json, so the public site doesn't carry them.
import './box.css'
import { load, niceDate, type Summary } from '../src/data.ts'
import { el, words } from '../src/dom.ts'

const KINDS = ['Something’s broken', 'Confusing', 'Idea']
const VERSION = import.meta.env.VITE_BETA.slice(0, 7)

let problem = ''
addEventListener('error', ({ message }) => { problem = message })
addEventListener('unhandledrejection', ({ reason }) => { problem = String(reason) })

/** What the page itself says went wrong, or the last error behind the scenes. */
const trouble = () => [words.map.failed, words.trouble].find((text) => document.querySelector('main')!.textContent.includes(text)) ?? (problem || 'No errors on this page')

function device() {
  const { userAgent } = navigator
  const system = ['iPhone', 'iPad', 'Android', 'Mac', 'Windows', 'Linux'].find((name) => userAgent.includes(name))
  const browser = [['Edg', 'Edge'], ['Firefox', 'Firefox'], ['FxiOS', 'Firefox'], ['Chrome', 'Chrome'], ['CriOS', 'Chrome'], ['Safari', 'Safari']].find(([mark]) => userAgent.includes(mark!))
  return `${browser?.[1] ?? 'Browser'} on ${system ?? 'something else'}, ${innerWidth} by ${innerHeight}`
}

const open = el('button', { class: 'btn dk feedback' }, 'Feedback')
const box = el('dialog', { class: 'note', 'aria-labelledby': 'note-title' })

function show(title: string, ...body: Node[]) {
  const close = el('button', { type: 'button', class: 'btn line' }, 'Close')
  close.addEventListener('click', () => box.close())
  box.replaceChildren(el('div', { class: 'head' }, el('h2', { id: 'note-title', tabindex: '-1' }, title), close), ...body)
}

async function ask() {
  const text = el('textarea', { required: '', maxlength: '2000', rows: '3' })
  const status = el('p', { role: 'alert' })
  const send = el('button', { class: 'btn' }, 'Send')
  const about = {
    page: document.title.split(' · ')[0]!,
    device: device(),
    version: `App version ${VERSION}`,
    problem: trouble().slice(0, 300),
  }
  const version = el('li', {}, about.version)
  const form = el('form', { class: 'stack' },
    el('fieldset', { class: 'chips' }, el('legend', { class: 'hid' }, 'What kind of note?'),
      ...KINDS.map((kind) => el('label', {}, el('input', { type: 'radio', name: 'kind', value: kind, required: '' }), kind))),
    el('label', {}, el('strong', {}, 'Tell us what happened'), text),
    el('div', { class: 'card sm' }, el('strong', {}, 'Sent with your note'),
      el('ul', {}, el('li', {}, `Page: ${about.page}`), el('li', {}, about.device), version, el('li', {}, about.problem), el('li', {}, 'From: your sign-in email'))),
    status, send)
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    send.disabled = true
    status.textContent = ''
    const kind = String(new FormData(form).get('kind'))
    try {
      const reply = await fetch('/feedback', { method: 'POST', body: JSON.stringify({ ...about, kind, text: text.value, address: location.href.slice(0, 2000) }), signal: AbortSignal.timeout(20_000) })
      const { number } = await reply.json()
      const again = el('button', { class: 'btn' }, 'Send another')
      again.addEventListener('click', ask)
      show(`Got it. That’s ticket ${number}.`, el('div', { class: 'stack' }, el('p', {}, 'Thanks. No traffic cones needed.'), again))
      box.querySelector('h2')!.focus()
    } catch {
      status.textContent = 'That didn’t send. Your note is still here, so try again.'
      send.disabled = false
    }
  })
  show('What’s going on?', form)
  if (!box.open) box.showModal()
  const summary = await load<Summary>('summary').catch(() => null)
  about.version += summary ? `, city data from ${niceDate(summary.asOf)}` : ', no city data'
  version.textContent = about.version
}

open.addEventListener('click', ask)
document.body.append(open, box)
