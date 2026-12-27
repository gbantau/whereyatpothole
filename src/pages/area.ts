// One of the five council districts: how it's doing, then every place that is waiting.
import { current, niceDate } from '../data.ts'
import { el, fill, link, words } from '../dom.ts'
import { areaButtons, board, goSearch, listTitle, searchForm, suggestions } from '../parts.ts'
import { search } from '../search.ts'
import type { Page } from '../main.ts'
import { findNumber } from './spot.ts'

type District = keyof typeof words.areas.names

const stat = (value: number | string, label: string, note: string) =>
  el('div', { class: 'card stat' }, el('strong', { class: 'big' }, value.toLocaleString('en-US')), el('strong', {}, label), el('span', { class: 'sm' }, note))

const trend = (now: number, before: number) =>
  fill(words.areas[now > before ? 'up' : now < before ? 'down' : 'same'], { count: before })

export function areaPage(letter: string): Page | undefined {
  const district = letter.toUpperCase() as District
  const name = words.areas.names[district]
  if (!name) return undefined
  return {
    title: name,
    reports: 'recent',
    body: ({ counted, asOf }, { areas, sinceGoal }) => {
      const here = counted.filter(({ lead }) => lead.district === district)
      const spots = current(here, asOf)
      const { waiting, atGoal, fixed, fixedBefore, made, madeBefore, typicalWait } = areas[district]!
      const title = el('h2', { 'aria-live': 'polite' })
      let query = ''
      const { map, list, chips, show, note } = board(spots, current(here, asOf, false), 5, (shown, found, list) => {
        title.textContent = !query ? listTitle(shown)
          : shown.length ? fill(shown.length === 1 ? words.results.one : words.results.count, { query, count: shown.length })
          : found.length ? words.results.hidden : words.areas.none
        if (query && !found.length) list.append(...suggestions(query, spots), link(`/search#q=${encodeURIComponent(query)}`, words.areas.city, 'btn line'))
      })
      const find = (typed: string) => {
        // A 311 number can be from anywhere in the city.
        if (findNumber(typed, []) !== undefined) return goSearch(typed)
        query = typed
        show(query ? search(query, spots) : spots)
        // On a phone the map sits between the search and its answer.
        if (query) list.scrollIntoView({ block: 'nearest' })
      }
      return [
        el('section', { class: 'in split' },
          el('div', { class: 'stack' },
            el('h1', {}, name),
            el('p', { class: 'sm' }, words.home.since),
            el('div', { class: 'four' },
              stat(waiting, words.track.waiting, fill(words.areas.atGoal, { count: atGoal, date: niceDate(sinceGoal.from) })),
              stat(fixed, words.areas.fixed, trend(fixed, fixedBefore)),
              stat(made, words.areas.reported, trend(made, madeBefore)),
              stat(waiting ? typicalWait : '–', words.score.wait, words.areas[waiting ? 'waitNote' : 'noWait']),
            ),
            searchForm(find, words.search.area),
          ),
          chips,
          el('div', { class: 'stack' }, title, list, note),
          map,
          areaButtons(district),
        ),
      ]
    },
  }
}
