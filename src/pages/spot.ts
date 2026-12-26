// One place and its story. Looking up a 311 number opens the same page, with one plain answer on top.
import { age, ageKind, closedKind, current, fullDate, isCounted, niceDate, type City, type Report, type Spot } from '../data.ts'
import { el, fill, icon, link, out, setTitle, tiles, words } from '../dom.ts'
import { REPORT_URL, cityPage, daysWords, dot, isAncient, mapBox, message, spotName } from '../parts.ts'
import type { Page } from '../main.ts'

const STATUS_URL = 'https://nola311.org/service-request-status'
const PLANNED_URL = 'https://nola.gov/icc/'

/** Takes "2026-1342799", "1342799" or "#2026-1342799". Undefined if it isn't a request number. */
export function findNumber(query: string, reports: Report[]) {
  // Numbers pasted from a text or email come with labels and punctuation.
  const digits = query.replace(/^\s*(311\b)?[a-z\s#.:]*/i, '').replace(/[\s#.,:/\-–—]/g, '')
  if (!/^\d{6,}$/.test(digits)) return undefined
  return reports.findLast(({ id }) => id.replace('-', '') === digits || id.split('-')[1] === digits) ?? null
}

/** What we can say about the spot a combined report was joined to. The city doesn't say which report. */
export function combined(spot: Spot, { created }: Report) {
  if (spot.open.length)
    return isAncient(spot.lead) ? words.report.ancient : fill(words.report.stillOpen, { days: daysWords(spot.days) })
  // Only a fix made after this report was filed can be about it.
  if (spot.kind === 'fix' && spot.lead.closed && spot.lead.closed >= created) return fill(words.report.spotFixed, { date: niceDate(spot.lead.closed) })
  return spot.reports.every(({ status }) => status === 'duplicate') ? words.report.unknown : words.report.noneOpen
}

const isOwner = ({ detail }: Report) => detail === 'Referred to Property Owner'
const nextWords = (report: Report) =>
  isOwner(report) ? words.next.owner : report.status !== 'city_fixed' && words.next[report.status as 'sent_elsewhere' | 'closed_other']

function answer(report: Report, spot: Spot) {
  const open = report.status === 'open'
  // None of the older ones we tried opened on the city's site, so there is nowhere to check back.
  const next = open ? isCounted(report) && words.report.openNext : report.status === 'duplicate' || (report.status === 'city_fixed' && spot.open.length) ? combined(spot, report) : nextWords(report)
  return el('div', { class: 'card answer' },
    el('span', { class: 'sm' }, fill(words.report.number, { id: report.id })),
    el('strong', {}, open ? fill(words.report.open, { status: report.detail }) : report.detail),
    // The box below already says what the last closing means.
    (spot.open.length > 0 || report.detail !== spot.lead.detail || report.status === 'duplicate') && next && el('span', {}, next),
  )
}

/** The first report since the last time this place was resolved. That is when the wait began. */
function waitBegan({ lead, reports }: Spot) {
  const before = reports.flatMap(({ status, closed }) => (status === 'city_fixed' && closed! < lead.closed! ? [closed!] : [])).sort().at(-1) ?? ''
  // One that closed before the last was made is a story that had ended.
  return reports.filter((report) => report === lead || (report.created >= before && (report.closed ?? '') >= lead.created)).sort((a, b) => a.created.localeCompare(b.created))[0]!
}

/** The big box: how long it has waited, or how it ended. */
function outcome(spot: Spot) {
  const { open, lead, reports, days, kind } = spot
  if (open.length) {
    const again = reports.some(({ created }) => created < lead.created)
    const label = `${days === 1 ? 'day' : 'days'} ${again ? words.spot.again : words.spot.waited}`
    return el('div', { class: 'card wait' }, icon('cone', 64),
      isAncient(lead)
        ? el('strong', {}, words.spot.since2019)
        : el('div', { role: 'img', 'aria-label': `${days} ${label}` }, tiles(String(days)), el('strong', {}, label)),
    )
  }
  const began = waitBegan(spot)
  return el('div', { class: `card ${kind}` },
    el('strong', { class: 'big' }, lead.detail),
    kind === 'fix' && lead.closed &&
      el('span', {}, isAncient(began) ? niceDate(lead.closed)
        : fill(words.spot.after, { date: niceDate(lead.closed), days: daysWords(age(began.created, lead.closed)) })),
    lead.status !== 'duplicate' && nextWords(lead) && el('span', {}, nextWords(lead)),
  )
}

/** Every report here, oldest first, each with where it stands now. */
const story = ({ reports }: Spot, asOf: string) =>
  el('ol', { class: 'story' }, ...reports.toReversed().map((report) => {
    const { id, status, created, closed } = report
    const date = isAncient(report) ? words.spot.earlier : niceDate(created)
    const open = status === 'open'
    return el('li', {}, dot(open ? ageKind(age(created, asOf)) : closedKind(status)), el('span', {},
      el('strong', {}, report.detail, !open && closed ? `, ${niceDate(closed)}` : ''),
      el('span', { class: 'sm' }, cityPage(id, fill(words.spot.number, { date, id })))))
  }))

/** The city's projects here, in its own words, or just a link to its map. */
function planned({ place }: Spot, { projects = [], checkedAt }: City) {
  const here = projects.filter(({ places }) => places.includes(place!))
  if (!here.length) return [el('p', { class: 'sm' }, out(PLANNED_URL, words.spot.planned), words.spot.plannedNote)]
  const date = (text: string) => (/^\d/.test(text) ? fullDate(text) : text)
  return [
    el('h2', {}, words.spot.project),
    ...here.map(({ name, phase, start, end }) =>
      el('p', {}, el('strong', {}, name), el('br', {}), fill(words.spot.projectDates, { phase, start: date(start), end: date(end) }))),
    el('p', { class: 'sm' }, fill(words.spot.projectNote, { date: niceDate(checkedAt) }), ' ', out(PLANNED_URL, words.spot.projectMap)),
  ]
}

function view(spot: Spot, city: City, report?: Report) {
  const { counted, asOf } = city
  setTitle(spotName(spot))
  const { status } = spot.lead
  return el('section', { class: 'in split' },
    el('div', { class: 'stack' },
      el('h1', {}, spotName(spot)),
      report && answer(report, spot),
      outcome(spot),
      status === 'sent_elsewhere' ? link('tel:311', words.spot.ask, 'btn line')
        : out(REPORT_URL, status === 'open' ? words.spot.reportToo : words.spot.reportAgain, 'btn'),
    ),
    el('div', { class: 'stack' },
      el('h2', {}, words.spot.story),
      story(spot, asOf),
      spot.lead.kind === 'block' && el('p', { class: 'sm' }, words.spot.block),
      !spot.reports.every(isCounted) && el('p', { class: 'sm' }, words.spot.older),
      ...planned(spot, city),
    ),
    mapBox([...current(counted, asOf).filter(({ key }) => key !== spot.key), spot], spot),
  )
}

export function missing(query: string) {
  setTitle(words.report.missing)
  return message(words.report.missing,
    el('p', {}, fill(words.report.mayBe, { query })),
    el('ul', { class: 'list' }, ...words.report.reasons.map(([title, text]) =>
      el('li', { class: 'row' }, el('span', {}, el('strong', {}, title!), el('span', { class: 'sm' }, text!))))),
    out(STATUS_URL, words.report.check, 'btn'),
    link('tel:311', words.report.call, 'btn line'),
    link('/', words.report.byStreet, 'btn line'),
  )
}

export const reportView = (report: Report, data: City) => view(data.spots.find(({ reports }) => reports.includes(report))!, data, report)

export const reportPage = (id: string): Page => ({
  reports: true,
  history: true,
  body: (data) => {
    const report = findNumber(id, data.reports)
    return [report ? reportView(report, data) : missing(id)]
  },
})

export const spotPage = (name: string): Page => ({
  reports: true,
  history: true,
  body: (data) => {
    const spot = data.spots.find(({ path }) => path === `/spot/${name}`)
    if (spot) return [view(spot, data)]
    setTitle(words.results.none)
    return [message(words.results.none, el('p', {}, words.spot.none), out(REPORT_URL, words.nav.report, 'btn'), link('/', words.report.byStreet, 'btn line'))]
  },
})
