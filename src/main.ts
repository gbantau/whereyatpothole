import './style.css'
import countsUrl from '../data/city-counts.json?url&no-inline'
import { age, isCounted, load, niceDate, toSpots, today, type City, type Reports, type Summary } from './data.ts'
import { el, fill, icon, link, out, setTitle, tiles, words } from './dom.ts'
import { areaPage } from './pages/area.ts'
import { home, near, results } from './pages/find.ts'
import { scoreboard } from './pages/score.ts'
import { spotPage } from './pages/spot.ts'
import { why } from './pages/why.ts'
import { DATA_URL, REPORT_URL, message } from './parts.ts'
import type { Counts } from './score.ts'

export type Page = {
  /** The tab's name before any data arrives. The front page has only the site's. */
  title?: string
  /** Shown at once, before any data arrives. */
  top?: Node[]
  /** Whether the page needs every report, and not only the totals. */
  reports?: boolean
  /** Whether it needs the older closed reports too, back to 2020. */
  history?: boolean
  /** Whether it needs the city's published counts. */
  counts?: boolean
  body: (data: City, summary: Summary, counts: Counts) => Node[]
}

export const notFound: Page = {
  title: words.notFound,
  top: [message(words.notFound, link('/', words.report.byStreet, 'btn'))],
  body: () => [],
}

const [, first = '', second = ''] = location.pathname.split('/')

function route(): Page {
  if (first === '') return home
  if (first === 'search') return results()
  if (first === 'near') return near
  if (first === 'spot') return spotPage(second)
  if (first === 'report') return results(second)
  if (first === 'area') return areaPage(second) ?? notFound
  if (first === 'scoreboard') return scoreboard
  if (first === 'why') return why
  return notFound
}

const nav = (path: string, text: string) =>
  el('a', { href: `/${path}`, ...(path === first && { 'aria-current': 'page' }) }, text)
const header = el('header', { class: 'top' }, el('div', { class: 'in' },
  el('a', { class: 'logo', href: '/' }, icon('logo', 26), el('span', { class: 'hid' }, words.name), tiles(words.name.toUpperCase())),
  el('nav', {},
    nav('', words.nav.map), nav('scoreboard', words.nav.scoreboard), nav('why', words.nav.why),
    out(REPORT_URL, words.nav.report, 'btn dk'),
  ),
))
const { title, top = [], reports, history, counts, body } = route()
setTitle(title)
const loading = el('p', { class: 'in', role: 'status' }, words.loading)
const main = el('main', {}, ...top, loading)
const dated = el('span')
document.body.append(header, main, el('footer', { class: 'in sm' }, dated, words.footer.independent))
// Only the part after # changes when searching from the results page.
addEventListener('hashchange', () => location.reload())
if (import.meta.env.VITE_BETA) void import('../beta/box.ts') // left out of the public site's build

try {
  const [summary, older, data, published] = await Promise.all([
    load<Summary>('summary'),
    history ? load<Reports>('history') : null,
    reports ? load<Reports>('reports') : null,
    counts ? fetch(countsUrl).then((response) => response.json() as Promise<Counts>) : null,
  ])
  const all = [...(older?.reports ?? []), ...(data?.reports ?? [])]
  const city = data && { ...data, reports: all, spots: toSpots(all, data.asOf), counted: toSpots(data.reports.filter(isCounted), data.asOf) }
  loading.replaceWith(...body(city!, summary, published!))
  const date = niceDate(summary.asOf)
  dated.append(out(DATA_URL, words.footer.data), fill(words.footer.date, { date }))
  if (age(summary.asOf, today()) > 5) main.prepend(el('p', { class: 'notice' }, fill(words.stale, { date })))
} catch {
  // A page with no numbers still reads fine when our data doesn't load.
  if (!reports && !counts) loading.remove()
  else {
    const again = el('button', { class: 'btn' }, words.tryAgain)
    again.addEventListener('click', () => location.reload())
    loading.replaceWith(el('section', { class: 'in one' }, el('h2', {}, words.trouble), el('p', {}, words.need311), again))
  }
}
