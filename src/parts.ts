// Pieces shared by the pages.
import { load, niceDate, type Kind, type Report, type Spot } from './data.ts'
import { el, fill, link, number, out, words } from './dom.ts'
import { suggest } from './search.ts'

export const REPORT_URL = 'https://nola311.org/service-request'
export const DATA_URL = 'https://data.nola.gov/d/2jgv-pqrq'

/** A link to the city's own page for a report, with its notes. None we tried from before 2023 opened. */
export const cityPage = (id: string, text: string) => (id >= '2023-' && id.includes('-') ? out(`https://opcd.quickbase.com/nav/app/bn79jh4a4/table/bn8jze2s7/action/dr?rid=${id.split('-')[1]}`, text) : text)

export const message = (title: string, ...children: (Node | string | false)[]) =>
  el('section', { class: 'in one' }, el('h1', {}, title), ...children)

export const goSearch = (query: string) => {
  if (query) location.assign(`/search#q=${encodeURIComponent(query)}`)
}

export function searchForm(find = goSearch, label = words.search.label, value = '') {
  const input = el('input', { type: 'search', 'aria-label': label, placeholder: label, autocomplete: 'off', maxlength: '100', value })
  // A head start on the largest file, while they type. If it fails, the results page loads it again.
  if (find === goSearch) input.addEventListener('focus', () => void load('history').catch(() => {}), { once: true })
  const form = el('form', { class: 'search', role: 'search', 'aria-label': label }, input, el('button', { class: 'btn' }, words.search.button))
  // Clearing it brings back an area's whole list. The other searches ignore an empty box.
  input.addEventListener('input', () => input.value || find(''))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    find(input.value.trim())
  })
  return form
}

export function suggestions(query: string, spots: Spot[]) {
  const close = suggest(query, spots).map((street) => link(`/search#q=${encodeURIComponent(street)}`, street, 'btn line'))
  return close.length ? [el('p', {}, words.results.suggest), ...close] : []
}

export const daysWord = (days: number) => (days === 1 ? words.spot.day : words.spot.days)

/** Records dated 2019 were all given one date, so we never say how old they are. */
export const isAncient = ({ created }: Report) => created < '2020-01-01'

export const spotName = ({ place }: Spot) => place ?? words.spot.unlisted

const monthYear = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** One line under a spot's name: how long it has waited, or how it was closed. */
export function spotLine({ open, lead, kind, days, point }: Spot, onMap = !!point) {
  const line = !open.length
    ? kind === 'fix' && lead.closed ? fill(words.spot.fixedOn, { date: niceDate(lead.closed) }) : lead.detail
    : isAncient(lead) ? words.spot.since2019
    : kind === 'old' ? fill(words.spot.waitingSince, { month: monthYear.format(new Date(lead.created)) })
    : fill(words.spot.waitingDays, { days: `${number(days)} ${daysWord(days)}` })
  return onMap ? line : `${line} · ${words.spot.offMap}`
}

export const dot = (kind: string) => el('span', { class: `dot ${kind}`, 'aria-hidden': 'true' })

/** The first few spots, and a button for the rest. */
export function spotList(spots: Spot[], first = 50) {
  const row = (spot: Spot) =>
    el('li', {}, el('a', { class: 'row', href: spot.path },
      dot(spot.kind),
      el('span', {}, el('strong', {}, spotName(spot)), el('span', { class: 'sm' }, spotLine(spot))),
    ))
  const list = el('ul', { class: 'list' }, ...spots.slice(0, first).map(row))
  if (spots.length <= first) return [list]
  const fixed = spots.filter(({ kind }) => kind === 'fix').length
  // The headings count only places still waiting, so say why this number is bigger.
  const label = fixed && fixed < spots.length ? words.areas.allMixed : words.areas.all
  const all = el('button', { class: 'plain' }, fill(label, { count: spots.length, fixed }))
  all.addEventListener('click', () => {
    const rest = spots.slice(first).map(row)
    list.append(...rest)
    all.remove()
    rest[0]!.querySelector('a')!.focus()
  })
  return [list, all]
}

/** The map loads after the page's words, so a slow or blocked map never holds up the answer. */
export function mapBox(spots: Spot[], focus?: Spot, close?: Spot[], moved?: (shown: Spot[]) => void) {
  // Nothing to draw: say so rather than showing a map of somewhere else.
  if (focus ? !focus.point : !spots.some(({ point }) => point)) return el('p', { class: 'map off' }, words.spot.offMap)
  const box = el('div', { class: 'map', role: 'region', 'aria-label': words.map.label })
  import('./map.ts').then(({ showMap }) => showMap(box, spots, focus, close, moved)).catch(() => {
    box.classList.add('off')
    box.replaceChildren(el('p', {}, words.map.failed))
  })
  return box
}

const CHIPS = ['new', 'mid', 'old', 'fix'] as const

/** A map and what its colors mean, for a page without color buttons. Blue and gray are there only if the map has them. */
export const keyedMap = (...about: Parameters<typeof mapBox>) => [
  el('ul', { class: 'legend key', 'aria-label': words.map.key }, ...([...CHIPS, 'sent', 'other'] as const)
    .filter((kind, i) => i < CHIPS.length || about[0].some((spot) => spot.kind === kind && spot.point))
    .map((kind) => el('li', {}, dot(kind), kind === 'fix' ? words.track.resolved : words.kinds[kind]))),
  mapBox(...about),
]

export const areaButtons = (here?: string) =>
  el('nav', { class: 'areas', 'aria-label': words.home.areas }, ...Object.entries(words.areas.names).sort().map(([letter, name]) =>
    el('a', { href: `/area/${letter.toLowerCase()}`, ...(letter === here && { 'aria-current': 'page' }) },
      el('small', {}, fill(words.areas.district, { letter })), ' ', name.split(', ').slice(0, 2).join(', '))))

/** How many places the map can't show, and a pop-up that lists them. */
function offMap(spots: Spot[]) {
  if (!spots.length) return el('div')
  const title = fill(words.map.off, { count: spots.length })
  const box = el('dialog', { 'aria-label': title }, el('div', { class: 'head' }, el('h2', {}, title), el('form', { method: 'dialog' }, el('button', { class: 'btn line' }, words.map.locale['Popup.Close']))),
    el('ul', { class: 'list' }, ...spots.map((spot) => el('li', { class: 'row' }, dot(spot.kind), el('span', {},
      el('strong', {}, link(spot.path, spotName(spot))),
      el('span', { class: 'sm' }, spotLine(spot, true), ' · ', cityPage(spot.lead.id, fill(words.report.number, { id: spot.lead.id }))))))))
  const open = el('button', { class: 'plain' }, title)
  open.addEventListener('click', () => box.showModal())
  return el('div', {}, open, box)
}

/** What a list that opens with the longest wait is called, whatever color is picked. */
export const listTitle = ([first]: Spot[]) =>
  !first ? words.results.hidden : first.kind === 'fix' ? words.kinds.fix : words.areas.longest

/** Color buttons that are the key and the filter: one tap shows only that color, a second tap or a new list brings all back. For a map and the list that says the same things. */
export function board(spots: Spot[], unnamed: Spot[], first: number, after?: (shown: Spot[], found: Spot[], list: HTMLElement) => void) {
  let only: Kind | undefined
  const map = mapBox(spots)
  const list = el('div', { class: 'stack' })
  const totals = CHIPS.map(() => el('span'))
  let found = spots
  const show = (next?: Spot[]) => {
    if (next) [found, only] = [next, undefined]
    const shown = found.filter(({ kind }) => !only || kind === only)
    list.replaceChildren(...spotList(shown, first))
    CHIPS.forEach((chip, i) => { totals[i]!.textContent = ` (${number(found.filter(({ kind }) => kind === chip).length)})` })
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(CHIPS[i] === only)))
    after?.(shown, found, list)
    map.dataset.shown = shown.map(({ key }) => key).join('|')
    map.dispatchEvent(new Event('filter'))
  }
  const buttons = CHIPS.map((kind, i) => {
    const chip = el('button', {}, dot(kind), el('span', {}, words.kinds[kind], totals[i]!))
    chip.addEventListener('click', () => {
      only = only === kind ? undefined : kind
      show()
    })
    return chip
  })
  const chips = el('div', { class: 'legend key chips', role: 'group', 'aria-label': words.kinds.label }, ...buttons)
  show()
  return { map, list, chips, show, note: offMap([...unnamed, ...spots.filter(({ point }) => !point)]) }
}
