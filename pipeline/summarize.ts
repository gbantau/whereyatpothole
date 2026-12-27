import { addDays, age, ageKind, isCounted, toSpots, yearBefore, type Spot } from '../src/data.ts'
import type { Report } from './clean.ts'

const AREAS = ['A', 'B', 'C', 'D', 'E'] as const

const count = <T>(list: T[], test: (item: T) => boolean) => list.filter(test).length
const fixedAfter = (spot: Spot, date: string, through = '9999') =>
  spot.reports.some(({ status, closed }) => status === 'city_fixed' && !!closed && closed > date && closed <= through)

function tally(keys: (string | null)[]) {
  const counts: Record<string, number> = {}
  for (const key of keys) counts[key ?? 'none'] = (counts[key ?? 'none'] ?? 0) + 1
  return counts
}

const openOn = ({ created, status, closed }: Report, date: string) =>
  created <= date && (status === 'open' || (!!closed && closed > date))

/** How a set of places is doing now, against the day the goal began and the 90 days before. */
function standing(spots: Spot[], asOf: string, goalFrom: string) {
  const [recent, before] = [addDays(asOf, -90), addDays(asOf, -180)]
  const made = (after: string, through: string) =>
    count(spots, ({ reports }) => reports.some(({ created }) => created > after && created <= through))
  const waits = spots.filter(({ open }) => open.length).map(({ days }) => days).sort((a, b) => a - b)
  return {
    waiting: waits.length,
    atGoal: count(spots, ({ reports }) => reports.some((report) => openOn(report, goalFrom))),
    typicalWait: waits[waits.length >> 1] ?? 0,
    fixed: count(spots, (spot) => fixedAfter(spot, recent)),
    fixedBefore: count(spots, (spot) => fixedAfter(spot, before, recent)),
    made: made(recent, asOf),
    madeBefore: made(before, recent),
  }
}

/** Days until half of a district's reports from the past two years were resolved, or null if half never were. Duplicates, and closed reports with no date, are left out.
 *  A report still open, or closed another way, counts only for the days we could watch it (the Kaplan-Meier method). */
function usualWait(reports: Report[], asOf: string) {
  const watched = reports
    .filter(({ status, created, closed }) => status !== 'duplicate' && (closed || status === 'open') && created > yearBefore(yearBefore(asOf)))
    .map(({ status, created, closed }) => ({ days: age(created, closed ?? asOf), resolved: status === 'city_fixed' }))
    .sort((a, b) => a.days - b.days || Number(b.resolved) - Number(a.resolved))
  let waiting = 1
  for (const [i, { days, resolved }] of watched.entries()) {
    if (resolved) waiting *= 1 - 1 / (watched.length - i)
    if (waiting <= 0.5) return days
  }
  return null
}

const quarter = (date: string) => Number(date.slice(0, 4)) * 4 + Math.floor((Number(date.slice(5, 7)) - 1) / 3)

/** How a set of reports is doing now, and so far this month. */
function monthSoFar(reports: Report[], asOf: string) {
  const month = asOf.slice(0, 7)
  const waits = reports.filter(({ status }) => status === 'open').map(({ created }) => age(created, asOf)).sort((a, b) => a - b)
  return {
    open: waits.length,
    ages: { new: 0, mid: 0, old: 0, ...tally(waits.map(ageKind)) },
    typicalWait: waits[waits.length >> 1] ?? 0,
    made: count(reports, ({ created }) => created.startsWith(month)),
    fixed: count(reports, ({ status, closed }) => status === 'city_fixed' && !!closed?.startsWith(month)),
    closed: count(reports, ({ status, closed }) => status !== 'open' && !!closed?.startsWith(month)),
  }
}

/** Reports of any age made and closed after a day, each week, and when that pace would leave none open. Null if that is over ten years off, or never. */
function pace(reports: Report[], after: string, asOf: string) {
  const made = count(reports, ({ created }) => created > after)
  const closed = count(reports, ({ status, closed }) => status !== 'open' && !!closed && closed > after)
  const days = age(after, asOf)
  const left = (count(reports, ({ status }) => status === 'open') / (closed - made)) * days
  const weekly = (value: number) => Math.round((value / days) * 7)
  return { made: weekly(made), closed: weekly(closed), zero: closed > made && left < 3650 ? addDays(asOf, Math.round(left)) : null }
}

/** Every open report, whatever year it was made: at the end of each month since 2022, and now. */
function backlog(reports: Report[], asOf: string) {
  const months = Array.from({ length: 12 * (Number(asOf.slice(0, 4)) - 2022) }, (_, i) => new Date(Date.UTC(2023, i, 0)).toISOString().slice(0, 10))
  // Some are closed after the newest one was made, so now is what is open, not what was open that day.
  return [...months.filter((date) => date < asOf).map((date) => ({ date, open: count(reports, (report) => openOn(report, date)) })),
    { date: asOf, open: count(reports, ({ status }) => status === 'open') }]
}

/** The city's words for most closings. */
const WAYS = ['Resolved', 'Duplicate Request', 'Referred to External Agency']

/** Every 311 number on Scoreboard. It counts reports. Everywhere else counts places. */
function byReport(reports: Report[], asOf: string, goalFrom: string) {
  const fixes = reports.filter(({ status, closed }) => status === 'city_fixed' && closed)
  const recent = fixes.filter(({ closed }) => quarter(closed!) === quarter(asOf))
  const due = reports.filter(({ status, created }) =>
    status !== 'duplicate' && created > addDays(asOf, -180) && created <= addDays(asOf, -90))
  return {
    city: monthSoFar(reports, asOf),
    areas: Object.fromEntries(AREAS.map((area) => [area, monthSoFar(reports.filter(({ district }) => district === area), asOf)])),
    atGoal: count(reports, (report) => openOn(report, goalFrom)),
    stages: { pending: 0, inspected: 0, other: 0, ...tally(reports.flatMap(({ status, detail }) =>
      (status !== 'open' ? [] : detail === 'Pending' ? 'pending' : detail === 'Inspected' ? 'inspected' : 'other'))) },
    in90: { due: due.length, fixed: count(due, ({ status, created, closed }) => status === 'city_fixed' && !!closed && age(created, closed) <= 90) },
    oldFixes: count(recent, ({ created, closed }) => age(created, closed!) > 365),
    // How reports were closed in the eight quarters below.
    closings: tally(reports.filter(({ status, closed }) => status !== 'open' && !!closed && quarter(closed) > quarter(asOf) - 8)
      .map(({ detail }) => (WAYS.includes(detail) ? detail : 'other'))),
    // The last eight quarters, this one included.
    quarters: Array.from({ length: 8 }, (_, i) => {
      const at = quarter(asOf) - 7 + i
      const closed = count(reports, (report) => report.status !== 'open' && !!report.closed && quarter(report.closed) === at)
      const fixed = count(fixes, (report) => quarter(report.closed!) === at)
      const start = `${Math.floor(at / 4)}-${String((at % 4) * 3 + 1).padStart(2, '0')}-01`
      return { start, made: count(reports, ({ created }) => quarter(created) === at), fixed, other: closed - fixed }
    }),
  }
}

/** Every number the site shows that comes from 311. How each is worked out is in docs/spec.md. */
export function summarize(reports: Report[], checkedAt: string, goalFrom: string) {
  const asOf = reports.reduce((latest, { created }) => (created > latest ? created : latest), '')
  // A report we can't place might be a place we already count, so it is in none of these.
  const counted = reports.filter(isCounted)
  const named = toSpots(counted, asOf).filter(({ place }) => place)
  return {
    schema: 1,
    asOf,
    checkedAt,
    city: standing(named, asOf, goalFrom),
    areas: Object.fromEntries(AREAS.map((area) => [area, standing(named.filter(({ lead }) => lead.district === area), asOf, goalFrom)])),
    usualWait: Object.fromEntries(AREAS.map((area) => [area, usualWait(counted.filter(({ district }) => district === area), asOf)])),
    sinceGoal: { from: goalFrom, fixed: count(named, (spot) => fixedAfter(spot, addDays(goalFrom, -1))) },
    byReport: {
      ...byReport(counted, asOf, goalFrom),
      backlog: backlog(reports, asOf),
      pace: { recent: pace(reports, addDays(asOf, -90), asOf), sinceGoal: pace(reports, addDays(goalFrom, -1), asOf) },
      older: count(reports, (report) => report.status === 'open' && !isCounted(report)),
      olderFixed: count(reports, (report) => report.status === 'city_fixed' && (report.closed ?? '') >= goalFrom && !isCounted(report)),
    },
    // What tomorrow's run compares itself with. It covers every report open, or made or closed since 2022.
    check: {
      total: reports.length,
      status: tally(reports.map(({ status }) => status)),
      district: tally(reports.map(({ district }) => district)),
      has: { mapPoint: count(reports, ({ lat }) => lat !== null), closingDate: count(reports, ({ closed }) => closed !== null) },
      notListed: count(reports, ({ place }) => !place),
    },
  }
}
export type Summary = ReturnType<typeof summarize>

/** Open reports, plus any made or closed since January 1 of last year. */
export function published(reports: Report[], checkedAt: string) {
  const start = `${Number(checkedAt.slice(0, 4)) - 1}-01-01`
  return reports.filter((report) => report.status === 'open' || report.created >= start || (report.closed ?? '') >= start)
}

/** Reasons to keep yesterday's numbers. Empty means the update looks normal. */
export function oddChanges({ check: before }: Pick<Summary, 'check'>, { check: now }: Pick<Summary, 'check'>) {
  const problems: string[] = []
  if (now.total <= before.total * 0.98) problems.push(`Total fell from ${before.total} to ${now.total}`)
  for (const group of ['status', 'district', 'has'] as const)
    for (const key of Object.keys({ ...before[group], ...now[group] })) {
      const [old, current] = [before, now].map((check) => (check[group] as Record<string, number> | undefined)?.[key] ?? 0) as [number, number]
      const change = Math.abs(current - old)
      if (change > 50 && change > old * 0.15) problems.push(`${group} ${key} went from ${old} to ${current}`)
    }
  if (now.notListed / now.total - before.notListed / before.total > 0.05)
    problems.push(`"Location not listed" went from ${before.notListed} to ${now.notListed}`)
  return problems
}
