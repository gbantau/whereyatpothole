import { current, isCounted, niceDate } from '../data.ts'
import { el, fill, link, words } from '../dom.ts'
import { areaButtons, board, goSearch, searchForm, suggestions } from '../parts.ts'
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
    body: ({ reports, counted, asOf }, { areas, sinceGoal }) => {
      const older = reports.filter((report) => report.status === 'open' && report.district === district && !isCounted(report)).length
      const here = counted.filter(({ lead }) => lead.district === district)
      const spots = current(here, asOf)
      const { waiting, atGoal, fixed, fixedBefore, made, madeBefore, typicalWait } = areas[district]!
      let query = ''
      const { map, title, list, chips, show, note } = board(spots, current(here, asOf, false), older, (shown, found, list) => {
        if (!query) return
        if (shown.length) return fill(shown.length === 1 ? words.results.one : words.results.count, { query, count: shown.length })
        if (found.length) return words.results.hidden
        list.append(...suggestions(query, spots), link(`/search#q=${encodeURIComponent(query)}`, words.areas.city, 'btn line'))
        return words.areas.none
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
