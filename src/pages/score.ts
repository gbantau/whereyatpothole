// The score, from 311 alone. It counts reports, not potholes filled.
import { addDays, age, dates, niceDate, type Summary } from '../data.ts'
import { bar, el, fill, link, number, out, tiles, words } from '../dom.ts'
import { DATA_URL, dot } from '../parts.ts'
import type { Page } from '../main.ts'
import { fold, text } from './about.ts'

const said = words.score

const row = (value: string, label: string) =>
  el('p', { class: 'tally' }, tiles(value), el('span', { class: 'hid' }, value), ' ', el('strong', {}, label))

export const trendFrom = (said: Record<'up' | 'down' | 'same', string>, now: number, before: number) =>
  fill(said[now > before ? 'up' : now < before ? 'down' : 'same'], { count: before })

export function scoreCard({ city: { fixed, fixedBefore }, asOf }: Summary) {
  return el('div', { class: 'card navy' },
    row(number(fixed), said.places),
    el('p', {}, trendFrom(said, fixed, fixedBefore), ' ', fill(said.through, { date: niceDate(asOf) })),
    link('/scoreboard', said.see),
  )
}

export const monthOf = (date: string, month: 'short' | 'long' = 'short') =>
  dates(date, { month }).replace('Tháng', 'tháng')

function five({ byReport: { city, in90 }, asOf }: Summary) {
  const month = monthOf(asOf)
  return el('div', { class: 'nums' },
    row(number(city.open), said.open),
    row(number(city.made), fill(said.made, { month })),
    row(number(city.fixed), fill(said.fixed, { month })),
    row(number(city.typicalWait), said.wait),
    row(in90.fixed ? fill(said.oneIn, { count: Math.round(in90.due / in90.fixed) }) : '0', said.in90),
  )
}

function chart({ byReport: { quarters, oldFixes } }: Summary) {
  const most = Math.max(1, ...quarters.map(({ made, fixed, other }) => Math.max(made, fixed + other)))
  const part = (kind: string, value: number) => {
    const node = bar(kind, (value / most) * 100, 'height')
    node.append(el('b', { class: value / most < 0.14 ? 'out' : '' }, number(value)))
    return node
  }
  const { start, fixed, made } = quarters.at(-1)!
  return el('div', { class: 'panel' },
    el('h2', {}, fill(said.chart, { month: monthOf(start, 'long'), year: start.slice(0, 4), fixed, made })),
    el('ul', { class: 'legend' }, ...said.legend.map(([kind, label]) => el('li', {}, dot(kind!), label))),
    el('ul', { class: most > 999 ? 'plot long' : 'plot' }, ...quarters.map(({ start, made, fixed, other }, i) =>
      el('li', {},
        el('div', { class: 'cols', 'aria-hidden': 'true' },
          el('div', {}, part('made', made)),
          el('div', {}, part('sent', other), part('fixed', fixed))),
        said.quarters[Math.floor(Number(start.slice(5, 7)) / 3)]!, ' ', el('strong', {}, i < 7 ? start.slice(0, 4) : said.soFar),
        el('span', { class: 'hid' }, fill(said.quarter, { made, fixed, other })),
      ))),
    fixed > 0 && el('p', { class: 'sm' }, fill(said.chartNote, { fixed, old: oldFixes })),
  )
}

function at<T extends HTMLElement>(left: number, top: number, node: T) {
  node.style.left = `${left}%`
  node.style.top = `${top}%`
  return node
}

function closings({ byReport: { closings, quarters } }: Summary) {
  const total = Object.values(closings).reduce((sum, value) => sum + value, 0)
  const share = (way: string) => ((closings[way] ?? 0) / Math.max(1, total)) * 100
  const ring = el('div', { class: 'ring', 'aria-hidden': 'true' },
    at(50, 50, el('strong', {}, `${100 - Math.round(share('Resolved'))}%`, el('span', {}, said.legend[2]![1]!))))
  let from = 0
  ring.style.background = `conic-gradient(${said.closings.map(([way]) => {
    const [start, size] = [from, share(way!)]
    from += size
    const middle = ((start + size / 2) / 50) * Math.PI
    if (size > 6) ring.append(at(50 + 39 * Math.sin(middle), 50 - 39 * Math.cos(middle), el('b', {}, `${Math.round(size)}%`)))
    return `var(--${way === 'Resolved' ? 'green' : 'blue'}) ${start}% ${from - 0.6}%, #fff 0 ${from}%`
  }).join()})`
  return el('div', { class: 'panel side' }, el('h2', {}, said.closedHow), ring,
    el('ul', { class: 'legend ways' }, ...said.closings.map(([way, label]) =>
      el('li', {}, dot(way === 'Resolved' ? 'fixed' : 'sent'), label, ' ', el('strong', {}, `${Math.round(share(way!))}%`)))),
    el('p', { class: 'sm' }, fill(said.closedNote, { total, month: monthOf(quarters[0]!.start, 'long'), year: quarters[0]!.start.slice(0, 4) })))
}

function trend({ byReport: { backlog, pace: { recent: { made, closed } }, older }, asOf }: Summary) {
  const [first, last] = [backlog[0]!, backlog.at(-1)!]
  const most = backlog.reduce((high, month) => (month.open > high.open ? month : high))
  // Two years ahead, so the words beside today always have room.
  const x = (date: string) => (age(first.date, date) / age(first.date, addDays(asOf, 730))) * 100
  const y = (open: number) => 100 - (open / Math.max(1, most.open)) * 82
  const edge = (side: string) => backlog.map(({ date, open }) => `${x(date)}% calc(${y(open)}% ${side} 2px)`)
  const line = el('i')
  line.style.clipPath = `polygon(${[...edge('-'), ...edge('+').reverse()].join()})`
  const values = { made, closed, older, first: first.open, most: most.open, last: last.open, peak: niceDate(most.date) }
  const [start, peak, now] = said.marks.map((text) => fill(text, values))
  return el('div', { class: 'panel wide' },
    el('h2', {}, fill(said.backlog[1 + Math.sign(closed - made)]!, values)),
    el('div', { class: 'trend', role: 'img', 'aria-label': fill(said.line, values) },
      line,
      at(x('2026-12-22'), 0, el('b', { class: 'shown' }, said.machines)),
      at(0, y(first.open), el('b', { class: 'start' }, start!)),
      age(most.date, asOf) > 180 && at(x(most.date), y(most.open), el('b', {}, peak!)),
      at(x(asOf), y(last.open), el('b', { class: 'now' }, now!)),
      ...Array.from({ length: 14 }, (_, i) => `${2023 + i}`).filter((year, i) => x(year) < 97 && (x('2031') > 96 || i % 2 === 0)).map((year) => at(x(year), 100, el('span', {}, year))),
      at(x(asOf), y(last.open), dot('done'))),
    text(fill(said.backlogNote, values), 'sm'))
}

function rows(title: string, names: string[][], values: Record<string, number>) {
  const most = Math.max(1, ...Object.values(values))
  return el('div', {}, el('h2', {}, title),
    el('ul', { class: 'rows' }, ...names.map(([key, label]) =>
      el('li', {}, label, ' ', el('strong', {}, number(values[key!]!)), bar(key!, (values[key!]! / most) * 100)))))
}

/** Both tables are on the page, and the switch shows one of them. */
function districts({ byReport, byLocation, asOf }: Summary) {
  const table = (areas: Summary['byLocation'], by: number) => {
    const most = Math.max(1, ...Object.values(areas).map(({ open }) => open))
    return el('table', {},
      el('thead', {}, el('tr', {}, ...said.columns[by]!.map((name) => el('th', { scope: 'col' }, fill(name, { month: monthOf(asOf) }))))),
      el('tbody', {}, ...Object.entries(words.areas.names).map(([area, name]) => {
        const { open, ages, made, fixed, typicalWait } = areas[area]!
        return el('tr', {},
          el('th', { scope: 'row' }, link(`/area/${area.toLowerCase()}`, name),
            el('div', { class: 'ages', 'aria-hidden': 'true' }, ...Object.entries(ages).map(([kind, value]) => bar(kind, (value / most) * 100)))),
          ...[open, made, fixed, typicalWait].map((value, i) => el('td', {}, i === 3 && !open ? '–' : number(value))))
      })))
  }
  return el('div', { class: 'panel' },
    el('div', { class: 'head by', role: 'radiogroup', 'aria-label': said.byDistrict }, el('h2', {}, said.byDistrict), el('div', { class: 'line' }, ...said.by.map((name, by) =>
      el('label', {}, el('input', { class: 'hid', type: 'radio', name: 'by', ...(!by && { checked: '' }) }), name)))),
    el('ul', { class: 'legend' }, ...said.ages.map(([kind, label]) => el('li', {}, dot(kind!), label))),
    ...[byReport.areas, byLocation].map(table))
}

function how(summary: Summary) {
  const { byReport: { city, areas, atGoal, in90, older, olderFixed }, sinceGoal, asOf } = summary
  const inAreas = Object.values(areas).reduce((sum, { open }) => sum + open, 0)
  const values = {
    perWeek: Math.round((summary.city.fixed * 7) / 90),
    open: city.open, closed: city.closed, fixed: city.fixed, atGoal, older, olderFixed, inAreas, noArea: city.open - inAreas,
    due: in90.due, in90: in90.fixed, from: niceDate(sinceGoal.from), month: monthOf(asOf, 'long'), through: niceDate(asOf),
  }
  return fold(said.how, ...said.math.map(([title, text]) => el('p', {}, el('strong', {}, fill(title!, values)), ' ', fill(text!, values))))
}

export const scoreboard: Page = {
  title: words.nav.scoreboard,
  body: (_, summary) => {
    const { city, stages } = summary.byReport
    return [
      el('section', { class: 'board navy' },
        el('h1', { class: 'hid' }, words.nav.scoreboard), five(summary),
        el('p', { class: 'sm' }, out(DATA_URL, words.footer.data), fill(said.asOf, { date: niceDate(summary.asOf) }), words.home.since)),
      el('div', { class: 'panels' },
        chart(summary), closings(summary), trend(summary), districts(summary),
        el('div', { class: 'panel side lists' }, rows(said.waiting, said.ages, city.ages), rows(said.stage, said.stages, stages))),
      el('section', { class: 'in' }, how(summary)),
    ]
  },
}
