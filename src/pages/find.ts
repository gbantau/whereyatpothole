import { cityPoint, meters } from '../../pipeline/clean.ts'
import { current, yearBefore, type Spot } from '../data.ts'
import { babySpot, eggDay, secondLine, sinkholeDay } from '../eggs.ts'
import { el, fill, link, out, tiles, words } from '../dom.ts'
import { REPORT_URL, areaButtons, board, colorKey, goSearch, keyedMap, mapBox, message, searchForm, showPins, spotList, suggestions } from '../parts.ts'
import { search } from '../search.ts'
import type { Page } from '../main.ts'
import { scoreCard } from './score.ts'
import { findNumber, missing, view } from './spot.ts'

const front = el('section', { class: 'in split' }, el('div', { class: 'stack' },
  el('h1', { class: 'name', 'aria-label': words.name }, tiles(words.name.toUpperCase())),
  searchForm(),
))

export const home: Page = {
  top: [front],
  reports: 'recent',
  body: ({ counted, asOf }, summary) => {
    const spots = current(counted, asOf)
    const { map, title, list, chips, show, note } = board(spots, current(counted, asOf, false), summary.byReport.older)
    const band = secondLine(spots, asOf, map, chips, show)
    const baby = babySpot(spots, eggDay())
    // The map is loaded after this runs, so it finds the baby's place here.
    if (baby) map.dataset.baby = baby
    front.firstElementChild!.append(
      sinkholeDay() || '',
      el('h2', { class: 'big' }, fill(words.home.waiting, { count: summary.city.waiting })),
      el('p', { class: 'sm' }, words.home.since, baby ? el('span', { class: 'hint' }, ` ${words.eggs.hint}`) : ''),
    )
    // Near me and the second line sit on the map. With the map beside the panel, they hang under its key.
    front.append(el('div', { class: 'over' }, chips, el('div', { class: 'tools' }, link('/near', words.home.near, 'btn line'), band || '')), el('div', { class: 'stack' },
      scoreCard(summary),
      title, list, note,
      link('/about', words.home.meet),
    ), map, areaButtons())
    return []
  },
}

export function results(query = new URLSearchParams(location.hash.slice(1)).get('q') ?? ''): Page {
  const form = searchForm(goSearch, words.search.label, query)
  if (!query.trim()) return { title: words.search.label, top: [message(words.search.label, form)] }
  return {
    title: query,
    place: findNumber(query, []) === null,
    reports: 'all',
    body: (data, summary) => {
      const report = findNumber(query, data.reports)
      if (report) return [view(data.spots.find(({ reports }) => reports.includes(report))!, data, summary, report)]
      if (report === null) return [missing(query)]
      const found = search(query, data.spots)
      if (found.length) {
        const count = fill(found.length === 1 ? words.results.one : words.results.count, { query, count: found.length })
        return [el('section', { class: 'in split' }, el('div', { class: 'stack' }, el('h1', {}, count), form), el('div', { class: 'stack' }, ...spotList(found)), ...keyedMap(found))]
      }
      return [
        message(words.results.none,
          form,
          el('p', {}, fill(words.results.noneFor, { query })),
          ...suggestions(query, data.spots),
          out(REPORT_URL, words.nav.report, 'btn'),
        ),
      ]
    },
  }
}

export const near: Page = {
  title: words.near.title,
  reports: 'recent',
  body: ({ counted, asOf }) => {
    const section = message(words.near.title, el('p', {}, words.near.privacy), el('p', { role: 'status' }, words.near.finding), searchForm())
    const show = (here: [number, number] | null) => {
      if (!here) return section.replaceWith(message(words.near.refused, el('p', {}, words.near.why), section.querySelector('form')!))
      const away = ({ point }: Spot) => meters(here, point!)
      const sent = counted.filter(({ kind, place, lead }) => kind === 'sent' && place && (lead.closed ?? '') > yearBefore(asOf))
      const sorted = [...current(counted, asOf), ...sent].filter(({ point }) => point).sort((a, b) => away(a) - away(b))
      const close = sorted.slice(0, 10).filter((spot) => away(spot) <= 805)
      const start = close.length ? close : sorted.slice(0, 5)
      const count = el('p', { class: 'sm', role: 'status', tabindex: '-1' })
      const far = el('p', close.length ? { hidden: '' } : {}, words.near.far)
      const list = el('div', { class: 'stack' }, ...spotList(start))
      let first = 10
      list.addEventListener('click', ({ target }) => { if (target instanceof HTMLButtonElement) first = Infinity })
      // The list follows the map and you, and is redrawn only when its order changes, so a tap isn't lost. "See all" stays open. With no map, it keeps the nearest, at least five.
      let inView = start
      const hidden = new Set<string>()
      const wanted = (spots: Spot[]) => spots.filter(({ kind }) => !hidden.has(kind))
      const draw = () => {
        const shown = wanted(inView).sort((a, b) => away(a) - away(b))
        count.textContent = inView.length && !shown.length ? words.results.hidden : map.classList.contains('off') ? '' : shown.length ? fill(words.near.inView, { count: shown.length }) : words.near.empty
        far.hidden = sorted.some((spot) => away(spot) <= 805)
        const order = shown.map(({ path }) => path).join()
        if (order === list.dataset.order) return
        list.dataset.order = order
        const rows = () => [...list.querySelectorAll<HTMLAnchorElement>('a, button')]
        const at = rows().indexOf(document.activeElement as HTMLAnchorElement), path = rows()[at]?.pathname
        list.replaceChildren(...spotList(shown, first))
        if (at >= 0) (rows().find((row) => row.pathname === path) ?? rows()[at] ?? rows().at(-1) ?? count).focus()
      }
      const map = mapBox(sorted, undefined, start, (shown) => {
        inView = shown
        draw()
      }, here)
      const key = colorKey(hidden, () => {
        showPins(map, wanted(sorted))
        draw()
      }, (kind) => words.kinds[kind], ['new', 'mid', 'old', 'fix', 'sent'])
      navigator.geolocation.watchPosition(({ coords }) => {
        if (!map.classList.contains('off')) return
        here.splice(0, 2, coords.longitude, coords.latitude)
        inView = sorted.sort((a, b) => away(a) - away(b)).slice(0, Math.max(5, start.length))
        draw()
      })
      section.replaceWith(el('section', { class: 'in split' },
        el('div', { class: 'stack' }, el('h1', {}, words.near.title), far, count), key, list, map))
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => show(cityPoint({ latitude: String(coords.latitude), longitude: String(coords.longitude) })), () => show(null), { timeout: 10_000 })
    return [section]
  },
}
