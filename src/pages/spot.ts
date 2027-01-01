// One place and its story. Looking up a 311 number opens the same page, with one line on what happened to that report.
import projectPages from '../../data/project-pages.json'
import { addDays, age, ageKind, closedKind, current, fullDate, isCounted, dates, lastDay, niceDate, type City, type Report, type Spot, type Summary } from '../data.ts'
import { el, fill, link, number, out, setTitle, tiles, words } from '../dom.ts'
import { REPORT_URL, cityPage, daysWord, dot, isAncient, keyedMap, message, searchForm, spotName } from '../parts.ts'
import { mardiGrasSince, reportBand } from '../eggs.ts'
import type { Page } from '../main.ts'
import { monthOf } from './score.ts'
import { fold } from './about.ts'

const WATER_BOARD = '504-529-2837'
const OWNER = 'Referred to Property Owner'
const CITY_MAP = 'https://nola.gov/icc/'

export function findNumber(query: string, reports: Report[]) {
  // Numbers pasted from a text or email come with labels and punctuation.
  const digits = query.replace(/^\s*(311\b)?[a-z\s#.:]*/i, '').replace(/[\s#.,:/\-–—]/g, '')
  if (!/^\d{6,}$/.test(digits)) return undefined
  return reports.findLast(({ id }) => id.replace('-', '') === digits || id.split('-')[1] === digits) ?? null
}

// With a space that never breaks, so the year stays with its month.
const month = (date: string) => dates(date, { month: 'short', year: 'numeric' }).replace(' ', '\u00a0')
const madeOn = (report: Report) => (isAncient(report) ? words.spot.earlier : month(report.created))
const shortId = ({ id }: Report) => `#${id.split('-').at(-1)}`

/** A sentence with a link or button text where it says {link}. */
const around = (sentence: string, node: Node | string) => sentence.split('{link}').flatMap((part, i) => (i ? [node, part] : [part]))

const list = (...parts: (string | false | null | 0)[]) => parts.filter(Boolean).join(', ')

/** When the city closed it. Some only say "Closed", so the page says there is no reason to show. */
const closing = ({ detail, closed }: Report) =>
  detail === 'Closed' ? list(closed && month(closed), words.spot.noReason) : closed ? fill(words.spot.closed, { month: month(closed) }) : words.spot.undated

function projectHere({ place }: Spot, { projects = [], checkedAt }: City) {
  const here = projects.filter(({ places }) => places.includes(place!)).sort((a, b) => lastDay(a.end).localeCompare(lastDay(b.end)))
  const next = here.find(({ end }) => lastDay(end) >= checkedAt)
  const project = next ?? here.at(-1)
  return project && { ...project, late: !next, due: /^\d/.test(project.end) ? month(project.end) : project.end.slice(4) }
}
type Project = ReturnType<typeof projectHere>

/** Half of the district's reports are resolved by then. How it is worked out is in docs/place-page.md. */
function usually(district: string | null, { usualWait }: Summary) {
  const days = usualWait?.[district!]
  if (days === undefined) return ''
  if (days === null || days > 365) return words.track.overYear
  return days < 60 ? fill(words.track.usualDays, { days }) : fill(words.track.usualMonths, { months: Math.round(days / 30.4) })
}

const callButton = (text: string, phone: string, job = '') => el('a', { href: `tel:${phone}`, class: 'btn' }, text, ' ', el('small', {}, job, el('span', {}, phone)))
const councilPhone = (district: string) => `504-658-10${'ABCDE'.indexOf(district) + 1}0`

function nextStep(lead: Report, days: number) {
  const { status, detail, agency, district, created } = lead
  if (status === 'sent_elsewhere')
    return agency ? callButton(words.track.callWater, WATER_BOARD) : link('tel:311', detail === OWNER ? words.track.call : words.track.askWho, 'btn')
  if (status !== 'open') return out(REPORT_URL, words.track.again, 'btn')
  if (days > 365 && district)
    return callButton(fill(words.track.callCouncil, { name: words.track.council['ABCDE'.indexOf(district)]! }), councilPhone(district), fill(words.track.councilmember, { district }))
  if (days >= 90) return link('tel:311', words.track.call, 'btn')
  return fill(words.track.noNews, { month: monthOf(addDays(created, 90), 'long') })
}

function tracker(lead: Report, asOf: string, summary: Summary, project: Project) {
  const { status, detail, agency, closed, updated, created, district } = lead
  const [open, sent] = [status === 'open', status === 'sent_elsewhere']
  const days = age((sent && closed) || created, asOf)
  const who = agency && (open || closed) ? words.track.with[agency] : !sent ? words.track.waiting : detail === OWNER ? words.track.withOwner : words.track.withOther
  const ancient = isAncient(lead) && !(sent && closed)
  const label = ancient ? `${words.spot.since2019}, ${who}` : `${daysWord(days)} ${who}`
  const stop = (kind: string, name: string, note: string) => el('li', {}, dot(kind), el('strong', {}, name), el('span', {}, note))
  const step = nextStep(lead, days)
  const partOf = project && words.track[project.late ? 'partOfLate' : project.phase === 'Planned' ? 'partOfPlanned' : 'partOf']
  return el('div', { class: 'card track' },
    (open || sent) && el('div', { class: 'tally', role: 'img', 'aria-label': ancient ? label : `${number(days)} ${label}` },
      !ancient && tiles(number(days)), el('strong', {}, label)),
    el('ol', {},
      stop('done', words.track.reported, madeOn(lead)),
      stop(open ? ageKind(days) : closedKind(status), detail, !open ? closing(lead) : updated ? fill(words.track.updated, { month: month(updated) }) : ''),
      sent && stop('next', words.track.resolved, words.track.stops),
      open && (project ? stop('next', words.track.project, fill(project.late ? words.track.wasDue : words.track.due, { month: project.due }))
        : stop('next', words.track.resolved, usually(district, summary)))),
    project && el('p', {}, ...around(fill(partOf!, { month: project.due, link: '{link}' }), out((projectPages as Record<string, string>)[project.name] ?? CITY_MAP, words.track.publicWorks))),
    el('div', { class: 'ask' }, step, el('span', {}, ...(typeof step === 'string' || !(open || sent) ? [cityPage(lead.id, shortId(lead))]
      : open ? around(words.track.ask, cityPage(lead.id, shortId(lead))) : [`${words.track.about} `, cityPage(lead.id, shortId(lead))]))),
  )
}

const line = (text: string, answer: Node | string) => el('li', {}, el('span', {}, text), el('span', {}, answer))

/** The city's status words and how many reports have each, like "Closed: 2 Duplicate Request, 1 Resolved. " */
const statuses = (text: string, reports: Report[]) => reports.length > 0 && fill(text, { list: list(...[...new Set(reports.map(({ detail }) => detail))]
  .map((detail) => `${number(reports.filter((report) => report.detail === detail).length)} ${detail === 'Closed' ? words.spot.noReason : detail}`)) })

const allReports = ({ reports, open, lead }: Spot) =>
  fold(el('span', {}, fill(words.spot.all, { count: reports.length }), el('br'), el('span', { class: 'sm' },
    statuses(words.spot.openNow, open), statuses(words.spot.closedAs, reports.filter(({ status }) => status !== 'open')))),
    el('ul', {}, ...reports.map((report) =>
      line(list(report.detail, report.status !== 'open' && closing(report), !report.closed && fill(words.spot.made, { month: madeOn(report) })), cityPage(report.id, shortId(report))))),
    lead.kind === 'block' && el('p', { class: 'sm' }, words.spot.block))

function aboutProject({ name, phase, start, end }: NonNullable<Project>, checkedAt: string) {
  const date = (text: string) => (/^\d/.test(text) ? fullDate(text) : text)
  return fold(words.track.project,
    el('p', {}, el('strong', {}, name), el('br'), fill(words.spot.projectDates, { phase, start: date(start), end: date(end) })),
    el('p', { class: 'sm' }, fill(words.spot.projectNote, { date: niceDate(checkedAt) })))
}

const otherWays = ({ district }: Report) =>
  fold(words.push.title, el('ul', {},
    line(words.push.update, link('tel:311', words.track.call)),
    line(words.push.worse, out(REPORT_URL, words.push.photo)),
    line(words.push.water, link(`tel:${WATER_BOARD}`, WATER_BOARD)),
    ...(district ? [line(words.push.council, link(`tel:${councilPhone(district)}`, councilPhone(district)))] : []),
    line(words.push.planned, out(CITY_MAP, words.push.map))))

function sendButton(text: string) {
  const button = el('button', { class: 'btn' }, words.track.send)
  // The phone's own share menu. Closing it without sending is fine.
  button.addEventListener('click', () => navigator.share({ text, url: location.href }).catch(() => {}))
  return button
}

export function view(spot: Spot, city: City, summary: Summary, report?: Report) {
  const { counted, asOf, checkedAt } = city
  setTitle(spotName(spot))
  const { reports, open } = spot
  // Someone's own report leads while it is open or with another agency. Otherwise what matters is what's still open here.
  const unsettled = ({ status }: Report) => status === 'open' || status === 'sent_elsewhere'
  const lead = report && unsettled(report) ? report : spot.lead
  const project = lead.status === 'open' ? projectHere(spot, city) : undefined
  const other = unsettled(lead) && reports.find((another) => unsettled(another) && another.status !== lead.status)
  return el('section', { class: 'in split' },
    el('div', { class: 'stack' },
      searchForm(),
      el('h1', {}, spotName(spot)),
      report && report !== lead && el('p', { class: 'sm' },
        `${shortId(report)}: ${list(report.detail, closing(report))}. ${open.length ? words.spot.stillOpen : words.spot.noneOpen}`),
      report?.detail === 'Resolved' && reportBand(),
      tracker(lead, asOf, summary, project),
      lead.status === 'open' && typeof navigator.share === 'function' && sendButton(isAncient(lead) ? fill(words.track.messageOld, { place: spotName(spot) })
        : fill(words.track.message, { place: spotName(spot), days: `${number(age(lead.created, asOf))} ${daysWord(age(lead.created, asOf))}` })),
      lead.status === 'open' && !isAncient(lead) && age(lead.created, asOf) > 365 && mardiGrasSince(lead.created, asOf) > 0 && el('p', { class: 'sm' }, fill(words.eggs.mardi, { count: mardiGrasSince(lead.created, asOf) })),
      other && (other.status === 'open' || other.closed) && el('p', { class: 'sm' }, other.status === 'open' ? words.spot.alsoOpen : fill(other.agency ? words.spot.alsoWater : words.spot.alsoSent, { month: month(other.closed!) })),
      !isCounted(lead) && el('p', { class: 'sm' }, words.spot.older),
      reports.length > 1 && allReports(spot),
      project && aboutProject(project, checkedAt),
      unsettled(lead) && otherWays(lead),
    ),
    ...keyedMap([...current(counted, asOf).filter(({ key }) => key !== spot.key), spot], spot),
  )
}

export function missing(query: string) {
  setTitle(words.report.missing)
  return message(words.report.missing,
    el('p', {}, fill(words.report.mayBe, { query })),
    el('ul', { class: 'list' }, ...words.report.reasons.map(([title, text]) =>
      el('li', { class: 'row' }, el('span', {}, el('strong', {}, title!), el('span', { class: 'sm' }, text!))))),
    out('https://nola311.org/service-request-status', words.report.check, 'btn'),
    link('tel:311', words.report.call, 'btn line'),
    searchForm(),
  )
}

export const spotPage = (name: string): Page => ({
  place: true,
  reports: 'all',
  body: (data, summary) => {
    const spot = data.spots.find(({ path }) => path === `/spot/${name}`)
    if (spot) return [view(spot, data, summary)]
    setTitle(words.results.none)
    return [message(words.results.none, searchForm(), out(REPORT_URL, words.nav.report, 'btn'))]
  },
})
