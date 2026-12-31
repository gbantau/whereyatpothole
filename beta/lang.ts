// The beta's language button, and the short words a phone shows instead.
import { LANGUAGES, code, page } from './choose.ts'
import './box.ts'
import '../src/main.ts'
import { el } from '../src/dom.ts'
import './lang.css'

const { search, hash } = location
const nav = document.querySelector('header nav')!
const { label, name, phone } = LANGUAGES[code]
const both = (long: string, short: string) => [el('span', { class: 'wider' }, long), el('span', { class: 'narrow' }, short)]
const report = nav.querySelector('.btn')!
report.firstChild!.replaceWith(...both(report.firstChild!.textContent!, phone.report))
for (const [word, short] of Object.entries(phone)) {
  const link = nav.querySelector(`a[href="/${word}"]`)
  link?.replaceChildren(...both(link.textContent!, short))
}
const list = el('ul', { hidden: '', translate: 'no' }, ...Object.entries(LANGUAGES).map(([to, other]) =>
  el('li', {}, el('a', { href: `/${to}${page}${search}${hash}`, lang: to, ...(to === code && { 'aria-current': 'true' }) }, other.name))))
const button = el('button', { type: 'button', 'aria-expanded': 'false', 'aria-label': `${code.toUpperCase()}, ${label}: ${name}`, translate: 'no' },
  code.toUpperCase(), el('span', { 'aria-hidden': 'true' }, ' ▾'))
const menu = el('div', { class: 'languages' }, button, list)
const open = (yes: boolean) => {
  list.hidden = !yes
  button.setAttribute('aria-expanded', String(yes))
}
button.addEventListener('click', () => open(!!list.hidden))
// A tap elsewhere or the Escape key closes it, like any menu.
addEventListener('click', ({ target }) => menu.contains(target as Node) || open(false))
// Tabbing past it closes it too.
menu.addEventListener('focusout', ({ relatedTarget }) => relatedTarget && !menu.contains(relatedTarget as Node) && open(false))
menu.addEventListener('keydown', ({ key }) => {
  if (key !== 'Escape') return
  open(false)
  button.focus()
})
report.before(menu)
