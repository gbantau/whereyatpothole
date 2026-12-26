// The score: the city's own count, then what 311 says. The counts stay apart.
import { age, niceDate, today, type Summary } from '../data.ts'
import { bar, el, fill, link, number, out, tiles, words } from '../dom.ts'
import { DATA_URL, dot } from '../parts.ts'
import { score, type Counts } from '../score.ts'
import type { Page } from '../main.ts'
import { fold } from './why.ts'

const said = words.score
type Score = ReturnType<typeof score>

const perWeek = ({ sinceGoal: { from, fixed }, asOf }: Summary) =>
  Math.round(fixed / ((age(from, asOf) + 1) / 7))

const row = (value: string, label: string) =>
  el('p', { class: 'tally' }, tiles(value), el('span', { class: 'hid' }, value), ' ', el('strong', {}, label))

/** How the newest week went, or that this year has no count yet. */
function cheer({ year, goal, week, weeks, verdict, noCount }: Score) {
  if (noCount) return el('p', { class: 'cheer' }, el('strong', {}, fill(said.noCount, { year })))
  if (!week || !verdict) return false
  const { filled } = week
  const values = { filled, goal, over: filled - goal, left: goal - filled, trend: weeks.slice(-3).map((count) => number(count.filled)).join(', ') }
  const [headline, more] = said.verdict[verdict]
  return el('p', { class: 'cheer' }, el('strong', {}, fill(headline!, values)), ' ', fill(more!, values))
}

const filledOf = ({ week, average }: Score) => week?.filled ?? average

function goalBar(now: Score) {
  const percent = Math.round((filledOf(now) / now.goal) * 100)
  const label = fill(said.bar, { filled: filledOf(now), percent })
  return el('div', { class: 'bar', role: 'img', 'aria-label': label }, bar('new', Math.min(100, percent)))
}

const color = ({ verdict }: Score) => (verdict === 'beat' ? 'gold' : 'navy')
const goalWords = ({ goal }: Score) => fill(said.goal, { goal })
const asOfWords = (date: string) => fill(said.asOf, { date: niceDate(date) })

/** On the front page: the goal, the city's count, then the 311 count. Two counts, never added together. */
export function scoreCard(summary: Summary, counts: Counts) {
  const now = score(counts, today())
  const { year, week, total, count } = now
  const values = { year: total.through.slice(0, 4), from: niceDate(count.from), through: niceDate(count.through) }
  return el('div', { class: `card ${color(now)}` },
    el('h2', {}, goalWords(now)),
    cheer(now),
    row(number(filledOf(now)), fill(week ? said.filledWeek : total.through < year ? said.filledIn : said.filled, values)),
    goalBar(now),
    row(number(perWeek(summary)), said.located),
    el('p', {}, said.count, asOfWords(count.through), words.footer.data, asOfWords(summary.asOf)),
    link('/scoreboard', said.see),
  )
}

function goalRow(now: Score) {
  const { week, count: { source, through } } = now
  return el('div', { class: 'goal' },
    el('h1', {}, goalWords(now)),
    goalBar(now),
    el('p', {}, el('strong', {}, fill(week ? '{filled}' : said.about, { filled: filledOf(now) })), ' · ',
      out(source, fill(said.cityCount, { date: niceDate(through) }))),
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
  const month = monthOf(start, 'long')
  return el('div', { class: 'panel' },
    el('h2', {}, fill(said.chart, { month, fixed, made })),
    el('ul', { class: 'legend' }, ...said.legend.map(([kind, label]) => el('li', {}, dot(kind!), label))),
    el('ul', { class: 'plot' }, ...quarters.map(({ start, made, fixed, other }, i) =>
      el('li', {},
        el('div', { class: 'cols', 'aria-hidden': 'true' },
          el('div', {}, part('made', made)),
          el('div', {}, part('sent', other), part('fixed', fixed))),
        said.quarters[Math.floor(Number(start.slice(5, 7)) / 3)]!, ' ', el('strong', {}, i < 7 ? start.slice(0, 4) : said.soFar),
        el('span', { class: 'hid' }, fill(said.quarter, { made, fixed, other })),
      ))),
    el('p', { class: 'sm' }, fill(said.chartNote, { fixed, month, old: oldFixes })),
  )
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
  return el('div', { class: 'panel wide' }, el('h2', {}, said.byDistrict),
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

function how(summary: Summary, { average, total, before, since, weeksCounted }: Score) {
  const { byReport: { city, areas, atGoal, in90, older, olderFixed }, sinceGoal, asOf } = summary
  const inAreas = Object.values(areas).reduce((sum, { open }) => sum + open, 0)
  const values = {
    open: city.open, closed: city.closed, fixed: city.fixed, atGoal, older, olderFixed, inAreas, noArea: city.open - inAreas,
    due: in90.due, in90: in90.fixed, places: sinceGoal.fixed, perWeek: perWeek(summary),
    average, before, total: total.filled, since: Math.round(since / 100) * 100, weeks: weeksCounted.toFixed(1),
    from: niceDate(sinceGoal.from), date: niceDate(total.through), year: total.through.slice(0, 4),
    month: monthOf(asOf, 'long'), through: niceDate(asOf),
  }
  const [first, ...rest] = said.math.map(([title, text]) => el('p', {}, el('strong', {}, fill(title!, values)), ' ', fill(text!, values)))
  if (total.filledBeforeGoalSource) first!.append(fill(said.mathBefore, values), out(total.filledBeforeGoalSource, said.news))
  return fold(said.how, first!, ...rest)
}

export const scoreboard: Page = {
  title: words.score.title,
  counts: true,
  body: (_, summary, counts) => {
    const now = score(counts, today())
    const { city, stages } = summary.byReport
    return [
      el('section', { class: `board ${color(now)}` }, goalRow(now), cheer(now), five(summary),
        el('p', { class: 'sm' }, out(DATA_URL, words.footer.data), asOfWords(summary.asOf), words.home.since)),
      el('div', { class: 'panels' },
        chart(summary),
        el('div', { class: 'panel lists' }, rows(said.waiting, said.ages, city.ages), rows(said.stage, said.stages, stages)),
        districts(summary)),
      el('section', { class: 'in' }, how(summary, now)),
    ]
  },
}
