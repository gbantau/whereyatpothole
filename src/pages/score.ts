// The score, from 311 alone. It counts reports, not potholes filled, so nothing here is measured against the city's goal.
import { weeklyGoals } from '../../data/city-counts.json'
import { addDays, age, fullDate, niceDate, type Summary } from '../data.ts'
import { bar, el, fill, link, number, out, tiles, words } from '../dom.ts'
import { DATA_URL, dot } from '../parts.ts'
import type { Page } from '../main.ts'
import { MACHINES, fold } from './why.ts'

const said = words.score

const row = (value: string, label: string) =>
  el('p', { class: 'tally' }, tiles(value), el('span', { class: 'hid' }, value), ' ', el('strong', {}, label))

/** On the front page: places resolved, the same way the area pages count them. */
export function scoreCard({ city: { fixed, fixedBefore }, asOf }: Summary) {
  const trend = said[fixed > fixedBefore ? 'up' : fixed < fixedBefore ? 'down' : 'same']
  return el('div', { class: 'card navy' },
    row(number(fixed), said.places),
    el('p', {}, fill(trend, { count: fixedBefore }), ' ', fill(said.through, { date: niceDate(asOf) })),
    link('/scoreboard', said.see),
  )
}

/** The month of a date, like "Dec". */
export const monthOf = (date: string, month: 'short' | 'long' = 'short') =>
  new Date(date).toLocaleDateString('en-US', { month, timeZone: 'UTC' })

/** Five numbers from 311: right now, and this month so far. */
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

/** Two bars for each quarter: reported, and closed. Every part shows its number, beside the bar when the part is short. */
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
    el('ul', { class: 'plot' }, ...quarters.map(({ start, made, fixed, other }, i) =>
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

/** Puts something at a point on a drawing, in percent from its top left. */
function at<T extends HTMLElement>(left: number, top: number, node: T) {
  node.style.left = `${left}%`
  node.style.top = `${top}%`
  return node
}

/** A ring of how the city closed reports: Resolved in green, every other way in blue. */
function closings({ byReport: { closings, quarters } }: Summary) {
  const total = Object.values(closings).reduce((sum, value) => sum + value, 0)
  const share = (way: string) => ((closings[way] ?? 0) / Math.max(1, total)) * 100
  const ring = el('div', { class: 'ring', 'aria-hidden': 'true' },
    el('strong', {}, `${100 - Math.round(share('Resolved'))}%`, el('span', {}, said.legend[2]![1]!)))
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

/** Are open reports piling up or going down, and when would they reach 0? */
function trend({ byReport: { backlog, pace: { recent: { made, closed, zero }, sinceGoal }, older }, sinceGoal: { from }, asOf }: Summary) {
  const [first, last] = [backlog[0]!, backlog.at(-1)!]
  const most = backlog.reduce((high, month) => (month.open > high.open ? month : high))
  // At least two years ahead, so the words beside today always have room.
  const end = [zero ?? '', addDays(asOf, 730)].sort()[1]!
  const x = (date: string) => (age(first.date, date) / age(first.date, end)) * 100
  const y = (open: number) => 100 - (open / Math.max(1, most.open)) * 82
  const line = (kind: string, points: { date: string; open: number }[]) => {
    const node = el('i', { class: kind })
    const edge = (side: string) => points.map(({ date, open }) => `${x(date)}% calc(${y(open)}% ${side} 2px)`)
    node.style.clipPath = `polygon(${[...edge('-'), ...edge('+').reverse()].join()})`
    return node
  }
  const when = (date: string | null) => (date ? fill(said.when, { year: date.slice(0, 4) }) : said.never)
  const values = { made, closed, older, first: first.open, most: most.open, last: last.open, peak: niceDate(most.date),
    year: `${zero?.slice(0, 4)}`, when: when(zero), goal: fullDate(from), goalWhen: when(sinceGoal.zero) }
  const [start, peak, now, done] = said.marks.map((text) => fill(text, values))
  return el('div', { class: 'panel wide' },
    el('h2', {}, fill(said.backlog[1 + Math.sign(closed - made)]!, values)),
    el('p', {}, fill(said.zero, values)),
    el('div', { class: 'trend', role: 'img', 'aria-label': fill(said.line, values) },
      line('', backlog), zero && line('guess', [last, { date: zero, open: 0 }]),
      at(x('2026-12-22'), 0, el('b', { class: 'shown' }, said.machines)),
      x(asOf) > 45 && at(0, y(first.open), el('b', { class: 'start' }, start!)),
      age(most.date, asOf) > 180 && at(x(most.date), y(most.open), el('b', {}, peak!)),
      at(x(asOf), y(last.open), el('b', { class: zero ? 'now' : 'ahead' }, now!)),
      zero && at(x(zero) * 0.73 + x(asOf) * 0.27, 100, el('b', { class: 'end' }, done!)),
      ...Array.from({ length: 14 }, (_, i) => `${2023 + i}`).filter((year, i) => x(year) < 97 && (x('2031') > 96 || i % 2 === 0)).map((year) => at(x(year), 100, el('span', {}, year))),
      at(x(asOf), y(last.open), dot('done'))),
    el('p', { class: 'sm' }, fill(said.backlogNote, values), out(MACHINES, words.why.newsDate)))
}

/** A short list, each number with a bar beneath it. */
function rows(title: string, names: string[][], values: Record<string, number>) {
  const most = Math.max(1, ...Object.values(values))
  return el('div', {}, el('h2', {}, title),
    el('ul', { class: 'rows' }, ...names.map(([key, label]) =>
      el('li', {}, label, ' ', el('strong', {}, number(values[key!]!)), bar(key!, (values[key!]! / most) * 100)))))
}

/** In the site's usual order, never ranked: more reports can just mean more people reporting. */
function districts({ byReport: { areas }, asOf }: Summary) {
  const most = Math.max(1, ...Object.values(areas).map(({ open }) => open))
  return el('div', { class: 'panel' }, el('h2', {}, said.byDistrict),
    el('ul', { class: 'legend' }, ...said.ages.map(([kind, label]) => el('li', {}, dot(kind!), label))),
    el('table', {},
      el('thead', {}, el('tr', {}, ...said.columns.map((name) => el('th', { scope: 'col' }, fill(name, { month: monthOf(asOf) }))))),
      el('tbody', {}, ...Object.entries(words.areas.names).map(([area, name]) => {
        const { open, ages, made, fixed, typicalWait } = areas[area]!
        return el('tr', {},
          el('th', { scope: 'row' }, link(`/area/${area.toLowerCase()}`, name),
            el('div', { class: 'ages', 'aria-hidden': 'true' }, ...Object.entries(ages).map(([kind, value]) => bar(kind, (value / most) * 100)))),
          ...[open, made, fixed, typicalWait].map((value, i) => el('td', {}, i === 3 && !open ? '–' : number(value))))
      }))),
  )
}

function how(summary: Summary) {
  const { byReport: { city, areas, atGoal, in90, older, olderFixed }, sinceGoal, asOf } = summary
  const inAreas = Object.values(areas).reduce((sum, { open }) => sum + open, 0)
  const goal = weeklyGoals.at(-1)!
  const values = {
    goal: goal.potholes, goalFrom: niceDate(goal.from),
    open: city.open, closed: city.closed, fixed: city.fixed, atGoal, older, olderFixed, inAreas, noArea: city.open - inAreas,
    due: in90.due, in90: in90.fixed, places: sinceGoal.fixed, perWeek: Math.round(sinceGoal.fixed / ((age(sinceGoal.from, asOf) + 1) / 7)),
    from: niceDate(sinceGoal.from), month: monthOf(asOf, 'long'), through: niceDate(asOf),
  }
  const [first, ...rest] = said.math.map(([title, text]) => el('p', {}, el('strong', {}, fill(title!, values)), ' ', fill(text!, values)))
  first!.append(' ', out(goal.source, said.source))
  return fold(said.how, first!, ...rest)
}

export const scoreboard: Page = {
  title: words.nav.scoreboard,
  numbers: true,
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
