// Easter eggs: small jokes about potholes. They never change a number.
import band from '../design/sound/second-line.mp3'
import { addDays, age, niceDate, today, type Spot } from './data.ts'
import { el, fill, icon, link, words } from './dom.ts'

const said = words.eggs

// Fat Tuesdays from 2019 on. A test checks each against the date of Easter, and that none is skipped. The list ends in 2032.
export const MARDI_GRAS = [
  '2019-03-05', '2020-02-25', '2021-02-16', '2022-03-01', '2023-02-21', '2024-02-13', '2025-03-04',
  '2026-02-17', '2027-02-09', '2028-02-29', '2029-02-13', '2030-03-05', '2031-02-25', '2032-02-10',
]
// On dev only, ?day=2027-01-06 shows that day's eggs. The public build drops this.
export const eggDay = () => (import.meta.env.VITE_BETA && new URLSearchParams(location.search).get('day')) || today()

export const mardiGrasSince = (created: string, to: string) => MARDI_GRAS.filter((day) => day > created && day <= to).length

/** The waiting place with the baby today, from January 6 to Mardi Gras. The same for everyone, and nothing is saved. */
export function babySpot(spots: Spot[], day: string) {
  if (day.slice(5) < '01-06' || !MARDI_GRAS.some((tuesday) => tuesday.slice(0, 4) === day.slice(0, 4) && day <= tuesday)) return
  const waiting = spots.filter(({ open, point }) => open.length && point).map(({ key }) => key).sort()
  return waiting[((Date.parse(day) / 86_400_000) * 7919) % waiting.length]
}

/** Places marked Resolved in the last 7 days of data. */
export const thisWeek = (spots: Spot[], asOf: string) => spots.filter(({ open, lead }) =>
  // A closing can be later than the newest report made, which is what `asOf` is. Those wait, so the dates shown stay true.
  !open.length && lead.detail === 'Resolved' && lead.closed && lead.closed <= asOf && age(lead.closed, asOf) < 7)

/** A button that plays the band, then turns into the button that stops it. */
function bandButton(label: string, start = () => {}, end = () => {}) {
  const audio = new Audio()
  const button = el('button', { type: 'button', class: 'btn line' }, label)
  const stop = () => {
    audio.pause()
    button.textContent = label
    end()
  }
  button.addEventListener('click', () => {
    if (button.textContent !== label) return stop()
    // Loaded on the first tap, so nobody downloads music they didn't ask for. It can dance without sound.
    audio.src = band
    audio.play().catch(() => {})
    button.textContent = said.stop
    start()
  })
  audio.addEventListener('ended', stop)
  return { button, stop }
}

export const reportBand = () => bandButton(said.play).button

/** The home page's second line: this week's Resolved places dance, and `show` lists only them. */
export function secondLine(spots: Spot[], asOf: string, map: HTMLElement, chips: HTMLElement, show: (spots: Spot[]) => void) {
  const chosen = thisWeek(spots, asOf)
  if (!chosen.length) return false
  const dance = (keys: string) => {
    map.dataset.dance = keys
    map.dispatchEvent(new Event('dance'))
  }
  // Stays at the bottom of the screen, so the stop button is never scrolled away.
  const bar = el('div', { class: 'band navy' }, el('p', { role: 'status' }, fill(said.resolved, { count: chosen.length, from: niceDate(addDays(asOf, -6)), to: niceDate(asOf) })))
  const escape = ({ key }: KeyboardEvent) => key === 'Escape' && stop()
  const { button, stop } = bandButton(said.second, () => {
    document.body.append(bar)
    bar.append(button)
    button.focus()
    show(chosen)
    dance(chosen.map(({ key }) => key).join('|'))
    map.scrollIntoView({ block: 'center' })
    addEventListener('keydown', escape)
  }, () => {
    if (!bar.isConnected) return
    // From the bar or a dancer, the keyboard goes back to the button.
    const held = document.activeElement?.closest('.band, .dancer')
    home.append(button)
    bar.remove()
    removeEventListener('keydown', escape)
    dance('')
    show(spots)
    if (held) button.focus({ preventScroll: true })
  })
  const home = el('span', {}, button)
  // A color button ends the band first, then does its own job.
  chips.addEventListener('click', () => bar.isConnected && stop(), true)
  return home
}

export const sinkholeDay = () => eggDay().endsWith('-05-05') &&
  el('div', { class: 'card purple sinkhole' }, icon('sinkhole', 80), el('div', {}, el('h2', {}, said.sinkhole), el('p', {}, said.axle)))

export const fellIn = (search: Node) => el('section', { class: 'in one fell' },
  icon('fell', 280), el('h1', {}, words.notFound), el('p', {}, said.fell), link('/', said.climb, 'btn'), search)

/** A car bumps across the screen, then is gone. */
export function vroom() {
  const car = el('img', { class: 'car', src: icon('car', 120).src, alt: said.vroom, width: '120' })
  car.addEventListener('animationend', () => car.remove())
  document.body.append(car)
}
