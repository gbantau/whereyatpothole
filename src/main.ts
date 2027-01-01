import './style.css'
import { age, isCounted, load, niceDate, toSpots, today, type City, type Reports, type Summary } from './data.ts'
import { el, fill, icon, out, setTitle, tiles, words } from './dom.ts'
import { areaPage } from './pages/area.ts'
import { home, near, results } from './pages/find.ts'
import { scoreboard } from './pages/score.ts'
import { spotPage } from './pages/spot.ts'
import { about } from './pages/about.ts'
import { DATA_URL, REPORT_URL, searchForm } from './parts.ts'
import { fellIn } from './eggs.ts'

export type Page = {
  title?: string
  place?: boolean
  top?: Node[]
  /** The reports the page needs, if the totals aren't enough. "all" adds the older closed ones, back to 2020. */
  reports?: 'recent' | 'all'
  body?: (data: City, summary: Summary) => Node[]
}

export const notFound: Page = {
  title: words.notFound,
  top: [fellIn(searchForm())],
}

const [, first = '', second = ''] = (import.meta.env.VITE_BETA ? location.pathname.replace(/^\/(en|es|vi)(?=\/|$)/, '') : location.pathname).split('/')

const pages: Record<string, Page | undefined> = {
  '': home, near, scoreboard, about,
  search: results(), spot: spotPage(second), report: results(second), area: areaPage(second),
}

const nav = (path: string, text: string) =>
  el('a', { href: `/${path}`, ...(path === first && { 'aria-current': 'page' }) }, text)
const header = el('header', { class: 'top' }, el('div', { class: 'in' },
  el('a', { class: 'logo', href: '/' }, icon('logo', 26), el('span', { class: 'hid' }, words.name), tiles(words.name.toUpperCase())),
  el('nav', {},
    nav('', words.nav.map), nav('scoreboard', words.nav.scoreboard), nav('about', words.nav.about),
    out(REPORT_URL, words.nav.report, 'btn dk'),
  ),
))
const { title, place, top = [], reports, body } = (Object.hasOwn(pages, first) && pages[first]) || notFound
setTitle(title)
const loading = el('p', { class: 'in', role: 'status' }, words.loading)
const main = el('main', { class: place ? 'place' : '' }, ...top, loading)
const dated = el('span')
document.body.append(header, main, el('footer', { class: 'in sm' }, dated, words.footer.independent, ' ', out('https://www.instagram.com/whereyatpothole/', words.footer.follow)))
// Only the part after # changes when searching from the results page.
addEventListener('hashchange', () => location.reload())

// Not awaited, so the beta adds its language button right away. Added once the data arrived, it moved the links under a tap.
Promise.all([
  load<Summary>('summary'),
  reports === 'all' ? load<Reports>('history') : null,
  reports ? load<Reports>('reports') : null,
]).then(([summary, older, data]) => {
  const all = [...(older?.reports ?? []), ...(data?.reports ?? [])]
  const city = data && { ...data, reports: all, spots: toSpots(all, data.asOf), counted: toSpots(data.reports.filter(isCounted), data.asOf) }
  loading.replaceWith(...(body?.(city!, summary) ?? []))
  const date = niceDate(summary.asOf)
  dated.append(out(DATA_URL, words.footer.data), `, ${date}. `)
  if (age(summary.asOf, today()) > 5) main.prepend(el('p', { class: 'notice' }, fill(words.stale, { date })))
}).catch(() => {
  // A page that needs no numbers has said it all already.
  if (top.length && !reports) loading.remove()
  else {
    const again = el('button', { class: 'btn' }, words.tryAgain)
    again.addEventListener('click', () => location.reload())
    loading.replaceWith(el('section', { class: 'in one' }, el('h2', {}, words.trouble), el('p', {}, words.need311), again))
  }
})
