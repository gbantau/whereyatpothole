import { dates, load, niceDate, type Kind, type Report, type Spot } from './data.ts'
import { el, fill, link, number, out, words } from './dom.ts'
import { suggest } from './search.ts'
import { vroom } from './eggs.ts'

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
  input.addEventListener('input', () => input.value || find(''))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (/^vroom$/i.test(input.value.trim())) vroom()
    else find(input.value.trim())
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

export function spotLine({ open, lead, kind, days, point }: Spot, onMap = !!point) {
  const line = !open.length
    ? (kind === 'fix' || kind === 'sent') && lead.closed ? `${lead.agency ? words.spot.water : lead.detail} ${niceDate(lead.closed)}` : lead.detail
    : isAncient(lead) ? words.spot.since2019
    : kind === 'old' ? fill(words.spot.waitingSince, { month: dates(lead.created, { month: 'long', year: 'numeric' }) })
    : fill(words.spot.waitingDays, { days: `${number(days)} ${daysWord(days)}` })
  return onMap ? line : `${line} · ${words.spot.offMap}`
}

export const dot = (kind: string) => el('span', { class: `dot ${kind}`, 'aria-hidden': 'true' })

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
    list.append(...spots.slice(first).map(row))
    all.remove()
    list.children[first]!.querySelector('a')!.focus()
  })
  return [list, all]
}

/** The map loads after the page's words, so a slow or blocked map never holds up the answer. */
export function mapBox(spots: Spot[], focus?: Spot, close?: Spot[], moved?: (shown: Spot[]) => void, here?: [number, number]) {
  if (focus ? !focus.point : !spots.some(({ point }) => point)) return el('p', { class: 'map off' }, words.spot.offMap)
  const box = el('div', { class: 'map', role: 'region', 'aria-label': words.map.label })
  import('./map.ts').then(({ showMap }) => showMap(box, spots, focus, close, moved, here)).catch(() => {
    box.classList.add('off')
    box.replaceChildren(el('p', {}, words.map.failed))
  })
  return box
}

const CHIPS = ['new', 'mid', 'old', 'fix'] as const

export function showPins(map: HTMLElement, spots: Spot[]) {
  map.dataset.shown = spots.map(({ key }) => key).join('|')
  map.dispatchEvent(new Event('filter'))
}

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

export function colorKey(hidden: Set<string>, changed: () => void, name: (kind: Kind, i: number) => Node | string, kinds: readonly Kind[] = CHIPS) {
  return el('div', { class: 'legend key chips', role: 'group', 'aria-label': words.kinds.label }, ...kinds.map((kind, i) => {
    const button = el('button', { 'aria-pressed': 'true' }, dot(kind), name(kind, i))
    button.addEventListener('click', () => {
      if (!hidden.delete(kind)) hidden.add(kind)
      button.setAttribute('aria-pressed', String(!hidden.has(kind)))
      changed()
    })
    return button
  }))
}

export function board(spots: Spot[], unnamed: Spot[], older: number, searched?: (shown: Spot[], found: Spot[], list: HTMLElement) => string | undefined) {
  const hidden = new Set<string>()
  const map = mapBox(spots)
  const title = el('h2', { 'aria-live': 'polite' })
  const list = el('div', { class: 'stack' })
  const totals = CHIPS.map(() => el('span'))
  let found = spots
  const show = (next?: Spot[]) => {
    if (next) {
      found = next
      hidden.clear()
      for (const button of chips.children) button.setAttribute('aria-pressed', 'true')
    }
    const shown = found.filter(({ kind }) => !hidden.has(kind))
    list.replaceChildren(...spotList(shown, 5))
    CHIPS.forEach((chip, i) => { totals[i]!.textContent = ` (${number(found.filter(({ kind }) => kind === chip).length)})` })
    title.textContent = searched?.(shown, found, list) ?? (!shown[0] ? words.results.hidden : shown[0].kind === 'fix' ? words.kinds.fix : words.areas.longest)
    if (older && title.textContent === words.areas.longest) list.prepend(el('p', { class: 'sm' }, fill(words.areas.older, { count: older })))
    showPins(map, shown)
  }
  const chips = colorKey(hidden, () => show(), (kind, i) => el('span', {}, words.kinds[kind], totals[i]!))
  show()
  return { map, title, list, chips, show, note: offMap([...unnamed, ...spots.filter(({ point }) => !point)]) }
}
