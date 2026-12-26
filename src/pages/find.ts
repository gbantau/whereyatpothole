// The front page, search results and "Near me".
import { cityPoint, meters } from '../../pipeline/clean.ts'
import { current, type Spot } from '../data.ts'
import { el, fill, link, out, tiles, words } from '../dom.ts'
import { REPORT_URL, board, goSearch, listTitle, mapBox, message, searchForm, spotList } from '../parts.ts'
import { search, suggest } from '../search.ts'
import type { Page } from '../main.ts'
import { scoreCard } from './score.ts'
import { findNumber, missing, view } from './spot.ts'

/** Shown at once, so search works before any data arrives. The rest joins it. */
const front = el('section', { class: 'in split' }, el('div', { class: 'stack' },
  el('h1', { class: 'name', 'aria-label': words.name }, tiles(words.name.toUpperCase())),
  searchForm(),
))

export const home: Page = {
  top: [front],
  reports: 'recent',
  counts: true,
  body: ({ counted, asOf }, summary, counts) => {
    const title = el('h2', { 'aria-live': 'polite' })
    const { map, note, list, chips } = board(current(counted, asOf), current(counted, asOf, false), 5, (shown) => {
      title.textContent = listTitle(shown)
    })
    front.firstElementChild!.append(
      el('div', { class: 'head' }, el('h2', { class: 'big' }, fill(words.home.waiting, { count: summary.city.waiting })), link('/near', words.home.near, 'btn line')),
      el('p', { class: 'sm' }, words.home.since),
      chips,
    )
    front.append(el('div', { class: 'stack' },
      scoreCard(summary, counts),
      title, list, note,
      el('nav', { class: 'areas', 'aria-label': words.home.areas }, ...Object.entries(words.areas.names).map(([letter, name]) =>
        link(`/area/${letter.toLowerCase()}`, name.split(', ').slice(0, 2).join(', ')))),
      link('/why', words.home.meet),
    ), map)
    return []
  },
}

/** What a search finds, or one report's own address. */
export function results(query = new URLSearchParams(location.hash.slice(1)).get('q') ?? ''): Page {
  const form = searchForm(goSearch, words.search.label, query)
  return {
    title: query,
    reports: 'all',
    body: (data, summary) => {
      const report = findNumber(query, data.reports)
      if (report) return [view(data.spots.find(({ reports }) => reports.includes(report))!, data, summary, report)]
      if (report === null) return [missing(query)]
      const found = search(query, data.spots)
      if (found.length) {
        const count = fill(found.length === 1 ? words.results.one : words.results.count, { query, count: found.length })
        return [el('section', { class: 'in split' }, el('div', { class: 'stack' }, el('h1', {}, count), form), el('div', { class: 'stack' }, ...spotList(found)), mapBox(found))]
      }
      const close = suggest(query, data.spots)
      return [
        message(words.results.none,
          form,
          el('p', {}, fill(words.results.noneFor, { query })),
          close.length > 0 && el('p', {}, words.results.suggest),
          ...close.map((street) => link(`/search#q=${encodeURIComponent(street)}`, street, 'btn line')),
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
    const section = message(words.near.title, el('p', {}, words.near.privacy), el('p', { role: 'status' }, words.near.finding))
    const show = (here: [number, number] | null) => {
      if (!here) return section.replaceWith(message(words.near.refused, el('p', {}, words.near.why), searchForm()))
      const away = ({ point }: Spot) => meters(here, point!)
      const sorted = current(counted, asOf).filter(({ point }) => point).sort((a, b) => away(a) - away(b))
      const close = sorted.slice(0, 10).filter((spot) => away(spot) <= 805)
      const start = close.length ? close : sorted.slice(0, 5)
      const count = el('p', { class: 'sm', role: 'status' })
      const list = el('div', { class: 'stack' }, ...spotList(start))
      // The list follows the map: move it or zoom out, and the list shows what is in view.
      const map = mapBox(sorted, undefined, start, (shown) => {
        count.textContent = shown.length ? fill(words.near.inView, { count: shown.length }) : words.near.empty
        // The closest rows come back in the same order, so someone tabbing through them keeps their place.
        const at = [...list.querySelectorAll('a')].findIndex((row) => row === document.activeElement)
        list.replaceChildren(...spotList(shown, 10))
        list.querySelectorAll('a')[at]?.focus()
      })
      section.replaceWith(el('section', { class: 'in split' },
        el('div', { class: 'stack' }, el('h1', {}, words.near.title), !close.length && el('p', {}, words.near.far), count), list, map))
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => show(cityPoint({ latitude: String(coords.latitude), longitude: String(coords.longitude) })), () => show(null), { timeout: 10_000 })
    return [section]
  },
}
