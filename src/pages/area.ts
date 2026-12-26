// One of the five council districts: how it's doing, then every place that is waiting.
import { current } from '../data.ts'
import { el, fill, link, number, words } from '../dom.ts'
import { board, goSearch, listTitle, searchForm } from '../parts.ts'
import { search } from '../search.ts'
import type { Page } from '../main.ts'
import { findNumber } from './spot.ts'

type District = keyof typeof words.areas.names

export const areaLinks = () =>
  el('nav', { class: 'areas', 'aria-label': words.home.areas }, ...Object.entries(words.areas.names).map(([letter, name]) =>
    el('a', { href: `/area/${letter.toLowerCase()}` }, name.split(', ').slice(0, 2).join(', '))))

const stat = (value: number, label: string, note: string) =>
  el('div', { class: 'card stat' }, el('strong', { class: 'big' }, number(value)), el('strong', {}, label), el('span', { class: 'sm' }, note))

const trend = (now: number, before: number) =>
  fill(words.areas[now > before ? 'up' : now < before ? 'down' : 'same'], { count: before })

export function areaPage(letter: string): Page | undefined {
  const district = letter.toUpperCase() as District
  const name = words.areas.names[district]
  if (!name) return undefined
  return {
    title: name,
    reports: true,
    body: ({ counted, asOf }, { areas }) => {
      const here = counted.filter(({ lead }) => lead.district === district)
      const spots = current(here, asOf)
      const { waiting, atGoal, fixed, fixedBefore, made, madeBefore, typicalWait } = areas[district]
      const title = el('h2')
      let query = ''
      const { map, list, chips, show, note } = board(spots, current(here, asOf, false), 5, (shown, found, list) => {
        title.textContent = !query ? listTitle(shown)
          : shown.length ? fill(shown.length === 1 ? words.results.one : words.results.count, { query, count: shown.length })
          : found.length ? words.results.hidden : words.areas.none
        if (query && !found.length) list.append(link(`/search#q=${encodeURIComponent(query)}`, words.areas.city, 'btn line'))
      })
      const find = (typed: string) => {
        // A 311 number can be from anywhere in the city.
        if (findNumber(typed, []) !== undefined) return goSearch(typed)
        query = typed
        show(query ? search(query, spots) : spots)
        // On a phone the map sits between the search and its answer.
        if (query) list.scrollIntoView({ block: 'nearest' })
      }
      title.setAttribute('aria-live', 'polite')
      return [
        el('section', { class: 'in split' },
          el('div', { class: 'stack' },
            el('h1', {}, name),
            el('p', { class: 'sm' }, words.home.since),
            el('div', { class: 'four' },
              stat(waiting, words.areas.waiting, fill(words.areas.atGoal, { count: atGoal })),
              stat(fixed, words.areas.fixed, trend(fixed, fixedBefore)),
              stat(made, words.areas.reported, trend(made, madeBefore)),
              stat(typicalWait, words.areas.wait, words.areas.waitNote),
            ),
            searchForm(find, words.search.area),
            chips,
          ),
          el('div', { class: 'stack' }, title, list, note),
          map,
        ),
      ]
    },
  }
}
