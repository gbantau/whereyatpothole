// The site's data: loading it, grouping reports into spots, and dates. The daily job groups them here too.
import type { Report } from '../pipeline/clean.ts'
import type { PlacedProject } from '../pipeline/projects.ts'
import type { Summary } from '../pipeline/summarize.ts'

export type { Report, Summary }
export type Reports = { schema: 1; asOf: string; checkedAt: string; projects?: PlacedProject[]; reports: Report[] }
/** What a page gets: the reports, the places they are about, and the places our totals count. */
export type City = Reports & { spots: Spot[]; counted: Spot[] }
export type Kind = 'new' | 'mid' | 'old' | 'fix' | 'sent' | 'other'
export type Spot = {
  key: string
  path: string
  place: string | null
  /** Newest first. */
  reports: Report[]
  /** Oldest first. */
  open: Report[]
  /** The report that decides the color and the words. */
  lead: Report
  kind: Kind
  days: number
  point: [lon: number, lat: number] | null
}

/** A missing file comes back as a web page, so anything that isn't our data counts as failed. */
export async function load<T>(file: 'summary' | 'reports' | 'history'): Promise<T> {
  const response = await fetch(`/data/${file}.json`, { signal: AbortSignal.timeout?.(15_000) })
  const data = await response.json()
  if (data?.schema !== 1) throw new Error('not our data')
  return data
}

export const age = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000))
const local = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' })
export const today = () => local.format(new Date())
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10)
export const yearBefore = (date: string) => `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`
// Made once and reused, on first use, when the page's language is known. Making one for each date froze phones on a long list.
const made: Record<string, Intl.DateTimeFormat> = {}
export const lang = () => globalThis.document?.documentElement.lang || 'en'
export const dates = (date: string, options: Intl.DateTimeFormatOptions) =>
  (made[JSON.stringify(options)] ??= new Intl.DateTimeFormat(lang(), { ...options, timeZone: 'UTC' })).format(new Date(date))
export const niceDate = (date: string) =>
  dates(date, date.slice(0, 4) === today().slice(0, 4) ? { month: 'long', day: 'numeric' } : { dateStyle: 'long' })
export const fullDate = (date: string) => dates(date, { dateStyle: 'long' })

/** The map, areas and Scoreboard count reports made from 2023 on. Search and a place's own page keep the older ones. */
export const isCounted = ({ created }: Report) => created >= '2023-01-01'

const RANK: Kind[] = ['old', 'mid', 'new', 'fix', 'sent', 'other']
export const ageKind = (days: number): Kind => (days > 365 ? 'old' : days > 30 ? 'mid' : 'new')
export const closedKind = (status: Report['status']): Kind =>
  status === 'city_fixed' ? 'fix' : status === 'sent_elsewhere' ? 'sent' : 'other'

function toSpot(key: string, list: Report[], asOf: string): Spot {
  const reports = [...list].sort((a, b) => b.created.localeCompare(a.created))
  const open = reports.filter(({ status }) => status === 'open').reverse()
  // A closing says nothing about a report made after it, even one the city then combined.
  const settled = reports
    .filter(({ status }) => status !== 'duplicate')
    .sort((a, b) => (b.closed ?? '').localeCompare(a.closed ?? ''))[0]
  const stands = settled && (!settled.closed || reports[0]!.created <= settled.closed)
  const lead = open[0] ?? (stands ? settled : reports[0]!)
  const days = age(lead.created, asOf)
  const located = reports.find(({ lat }) => lat !== null)
  return {
    key,
    path: lead.place ? `/spot/${lead.place.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : `/report/${lead.id}`,
    place: lead.place,
    reports,
    open,
    lead,
    kind: open.length ? ageKind(days) : closedKind(lead.status),
    days,
    point: located ? [located.lon!, located.lat!] : null,
  }
}

/** One spot for each place. A report with no listed place stands alone. Longest wait first, then the newest closed. */
export function toSpots(reports: Report[], asOf: string) {
  // By hand, because iPhones only have Map.groupBy since iOS 17.4.
  const groups = new Map<string, Report[]>()
  for (const report of reports) groups.set(report.place ?? report.id, [...(groups.get(report.place ?? report.id) ?? []), report])
  return [...groups]
    .map(([key, list]) => toSpot(key, list, asOf))
    .sort((a, b) =>
      RANK.indexOf(a.kind) - RANK.indexOf(b.kind) ||
      (a.open.length ? b.days - a.days : (b.lead.closed ?? '').localeCompare(a.lead.closed ?? '')))
}

/** The places on the home and area pages: waiting, or resolved in the past year. Or the reports with no place we can name. */
export const current = (spots: Spot[], asOf: string, named = true) =>
  spots.filter(({ place, open, kind, lead }) => !!place === named && (open.length || (kind === 'fix' && (lead.closed ?? '') > yearBefore(asOf))))

/** The last day of a quarter, or the day itself, to compare as text. */
export const lastDay = (date: string) =>
  /^[A-Z]/.test(date) ? `${date.slice(-4)}-${{ Mar: '03', Jun: '06', Sep: '09', Dec: '12' }[date.slice(4, 7)]}-31` : date
