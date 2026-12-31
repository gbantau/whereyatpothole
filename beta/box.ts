// The Feedback button and its box. Only the beta is built with it. Its words are here, not in en.json, so the public site doesn't carry them.
import './box.css'
import { el, words } from '../src/dom.ts'

const KINDS = ['Something’s broken', 'Confusing', 'Idea']
const VERSION = import.meta.env.VITE_BETA.slice(0, 7)

let problem = ''
addEventListener('error', ({ message }) => { problem = message })
addEventListener('unhandledrejection', ({ reason }) => { problem = String(reason) })

/** What the page itself says went wrong, or the last error behind the scenes. */
const trouble = () => [words.map.failed, words.trouble].find((text) => document.querySelector('main')!.textContent.includes(text)) ?? (problem || 'No errors noticed')

function device() {
  const { userAgent } = navigator
  const system = ['iPhone', 'iPad', 'Android', 'Mac', 'Windows', 'Linux'].find((name) => userAgent.includes(name))
  const browser = [['Edg', 'Edge'], ['Firefox', 'Firefox'], ['FxiOS', 'Firefox'], ['Chrome', 'Chrome'], ['CriOS', 'Chrome'], ['Safari', 'Safari']].find(([mark]) => userAgent.includes(mark!))
  return `${browser?.[1] ?? 'Browser'} on ${system ?? 'something else'}, ${innerWidth} by ${innerHeight}`
}

const open = el('button', { class: 'btn dk feedback' }, 'Feedback')
const box = el('dialog', { class: 'note', 'aria-labelledby': 'note-title' })
// Made once, so closing the box keeps an unsent note.
const text = el('textarea', { required: '', maxlength: '2000', rows: '3' })
const picture = el('input', { type: 'file', accept: 'image/*' })
const preview = el('canvas', { class: 'shot', role: 'img', 'aria-label': 'The screenshot you’re sending', hidden: '' })
const remove = el('button', { type: 'button', class: 'btn line', hidden: '' }, 'Remove screenshot')
const status = el('p', { role: 'alert' })
const send = el('button', { class: 'btn' }, 'Send')
const about = el('ul')
const form = el('form', { class: 'stack' },
  el('fieldset', { class: 'chips' }, el('legend', { class: 'hid' }, 'What kind of note?'),
    ...KINDS.map((kind) => el('label', {}, el('input', { type: 'radio', name: 'kind', value: kind, required: '' }), kind))),
  el('label', {}, el('strong', {}, 'Tell us what happened'), text),
  el('label', {}, el('strong', {}, 'Screenshot, if it helps'), el('span', { class: 'sm' }, 'Choose one or paste it. Everything in the picture is sent.'), picture),
  preview, remove,
  el('div', { class: 'card sm' }, el('strong', {}, 'Sent with your note'), about),
  status, send)
let facts: Record<string, string> = {}
/** Shows what will be sent, so a picture can't go along unnoticed. */
async function picked() {
  const file = picture.files?.[0]
  preview.hidden = true
  remove.hidden = !file
  // Drawn, not linked, so nothing about the file is ever read as part of the page.
  const image = file && (await createImageBitmap(file).catch(() => null))
  if (!image || picture.files?.[0] !== file) return
  preview.width = Math.min(600, image.width)
  preview.height = Math.round((image.height * preview.width) / image.width)
  preview.getContext('2d')!.drawImage(image, 0, 0, preview.width, preview.height)
  preview.hidden = false
}
picture.addEventListener('change', picked)
remove.addEventListener('click', () => {
  picture.value = ''
  picked()
  picture.focus()
})
box.addEventListener('paste', ({ clipboardData }) => {
  // Office apps copy words with a picture of them. Words being pasted stay words.
  if (!clipboardData?.files.length || clipboardData.types.includes('text/plain')) return
  picture.files = clipboardData.files
  picked()
})

/** A smaller and smaller JPEG, until it fits in one GitHub comment. */
async function shrink(file: File) {
  const image = await createImageBitmap(file)
  for (let width = Math.min(1400, image.width); ; width *= 0.85) {
    const canvas = el('canvas', { width: String(Math.round(width)), height: String(Math.round((image.height * width) / image.width)) })
    // JPEG has no see-through, so see-through parts would come out black.
    const paint = canvas.getContext('2d')!
    paint.fillStyle = 'white'
    paint.fillRect(0, 0, canvas.width, canvas.height)
    paint.drawImage(image, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/jpeg', 0.6).split(',')[1]!
    // Empty means the canvas was too big for this browser.
    if (data && data.length <= 60_000) return data
    if (width < 50) return ''
  }
}

function show(title: string, body: Node) {
  const close = el('button', { type: 'button', class: 'btn line' }, 'Close')
  close.addEventListener('click', () => box.close())
  box.replaceChildren(el('div', { class: 'head' }, el('h2', { id: 'note-title', tabindex: '-1' }, title), close), body)
}

function ask() {
  // The date in the footer, so it is the data this tab shows. Not there if the data didn't load.
  const asOf = document.querySelector('footer a')?.nextSibling?.textContent?.replace(/^, |\. $/g, '')
  facts = {
    page: document.title.split(' · ')[0]!,
    address: location.href.slice(0, 2000),
    device: device(),
    version: `App version ${VERSION}, ${asOf ? `city data from ${asOf}` : 'no city data'}`,
    problem: trouble().slice(0, 300),
  }
  about.replaceChildren(...Object.values(facts).map((fact) => el('li', {}, fact)), el('li', {}, 'Your sign-in email'))
  show('What’s going on?', form)
  if (!box.open) box.showModal()
}

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  send.disabled = text.readOnly = true
  status.textContent = ''
  try {
    const file = picture.files?.[0]
    // A file the browser can't open as a picture must not hold back the words.
    const shot = file ? await shrink(file).catch(() => '') : ''
    const note = { ...facts, kind: new FormData(form).get('kind'), text: text.value, shot }
    const reply = await fetch('/feedback', { method: 'POST', body: JSON.stringify(note), signal: AbortSignal.timeout?.(shot ? 60_000 : 20_000) })
    const { number, lost } = await reply.json()
    if (!number) throw new Error('no ticket')
    form.reset()
    picked()
    const again = el('button', { class: 'btn' }, 'Send another')
    again.addEventListener('click', ask)
    show(`Got it. That’s ticket ${number}.`, el('div', { class: 'stack' }, el('p', {}, lost || (file && !shot) ? 'The words arrived, but the screenshot didn’t.' : 'Thanks. No traffic cones needed.'), again))
    box.querySelector('h2')!.focus()
  } catch {
    status.textContent = 'That didn’t send. Try again, or copy your note and reload the page.'
  }
  send.disabled = text.readOnly = false
  if (status.textContent) send.focus()
})
open.addEventListener('click', ask)
document.body.append(open, box)
