// The front page, search results and "Near me".
import { cityPoint, meters } from '../../pipeline/clean.ts'
import { current, type Spot } from '../data.ts'
import { el, fill, link, out, tiles, words } from '../dom.ts'
import { REPORT_URL, board, goSearch, listTitle, mapBox, message, searchForm, spotList } from '../parts.ts'
import { search, suggest } from '../search.ts'
import type { Page } from '../main.ts'
import { areaLinks } from './area.ts'
import { scoreCard } from './score.ts'
import { findNumber, missing, reportView } from './spot.ts'

/** Shown at once, so search works before any data arrives. The rest joins it. */
const front = el('section', { class: 'in split' }, el('div', { class: 'stack' },
  el('h1', { class: 'name', 'aria-label': words.name }, tiles(words.name.toUpperCase())),
  searchForm(),
))

export const home: Page = {
  top: [front],
  reports: true,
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
      title, list, note, areaLinks(), link('/why', words.home.meet),
    ), map)
    return []
  },
}

/** A list of spots with its map. */
const listed = (heading: Node[], spots: Spot[]) =>
  el('section', { class: 'in split' }, el('div', { class: 'stack' }, ...heading), el('div', { class: 'stack' }, ...spotList(spots)), mapBox(spots))

export function results(): Page {
  const query = new URLSearchParams(location.hash.slice(1)).get('q') ?? ''
  const form = searchForm(goSearch, words.search.label, query)
  return {
    title: query,
    reports: true,
    history: true,
    body: (data, summary) => {
      const report = findNumber(query, data.reports)
      if (report) return [reportView(report, data, summary)]
      if (report === null) return [missing(query)]
      const found = search(query, data.spots)
      if (found.length) {
        const count = fill(found.length === 1 ? words.results.one : words.results.count, { query, count: found.length })
        return [listed([el('h1', {}, count), form], found)]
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

/** The 10 closest within half a mile, or the 5 closest if there are none. */
function nearest(spots: Spot[], here: [number, number]) {
  const sorted = spots
    .filter(({ point }) => point)
    .map((spot) => ({ spot, away: meters(here, spot.point!) }))
    .sort((a, b) => a.away - b.away)
  const close = sorted.filter(({ away }) => away <= 805).slice(0, 10)
  return { far: !close.length, close: (close.length ? close : sorted.slice(0, 5)).map(({ spot }) => spot) }
}

export const near: Page = {
  title: words.near.title,
  reports: true,
  body: ({ counted }) => {
    const section = message(words.near.title, el('p', {}, words.near.privacy), el('p', { role: 'status' }, words.near.finding))
    const show = (here: [number, number] | null) => {
      if (!here) return section.replaceWith(message(words.near.refused, el('p', {}, words.near.why), searchForm()))
      const { far, close } = nearest(counted, here)
      section.replaceWith(listed([el('h1', {}, words.near.title), ...(far ? [el('p', {}, words.near.far)] : [])], close))
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => show(cityPoint({ latitude: String(coords.latitude), longitude: String(coords.longitude) })), () => show(null), { timeout: 10_000 })
    return [section]
  },
}
