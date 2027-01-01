import { expect, test, vi } from 'vitest'
import type { Report } from '../pipeline/clean.ts'
import { oddChanges, published, summarize } from '../pipeline/summarize.ts'
import { current, today, toSpots } from '../src/data.ts'

let next = 0
const report = (over: Partial<Report>): Report => ({
  id: `2026-${1000000 + next++}`,
  district: 'A',
  place: '6000 block of Bullard Ave',
  kind: 'block',
  lat: null,
  lon: null,
  status: 'open',
  detail: 'Closed',
  created: '2026-12-01',
  closed: null,
  ...over,
})
const fixed = (created: string, closed: string, over = {}) => report({ status: 'city_fixed', created, closed, ...over })

const GOAL = '2026-03-30'
const place = (n: number) => ({ place: `${n}00 block of Bullard Ave` })
const reports = [
  // Waiting since before the goal, with two reports at one place.
  report({ created: '2023-01-01', ...place(1) }),
  report({ created: '2026-12-22', ...place(1) }),
  // Waiting: day 30 is new, day 31 is not.
  report({ created: '2026-11-23', ...place(2), district: 'B' }),
  report({ created: '2026-11-22', ...place(3), district: 'B' }),
  // Fixed on day 30, on day 31, and long ago but open when the goal began.
  fixed('2026-10-01', '2026-10-31', place(4)),
  fixed('2026-10-01', '2026-11-01', place(5)),
  fixed('2023-05-01', '2026-04-05', place(6)),
  // Fixed twice in one month at one place, and again the next.
  fixed('2026-08-01', '2026-08-10', place(7)),
  fixed('2026-08-02', '2026-08-11', place(7)),
  fixed('2026-09-01', '2026-09-02', place(7)),
  // Closed without a fix.
  report({ status: 'duplicate', created: '2026-10-01', closed: '2026-10-02', ...place(8) }),
  report({ status: 'closed_other', detail: 'Invalid Case', created: '2026-10-01', closed: '2026-10-02', ...place(9) }),
  report({ status: 'sent_elsewhere', created: '2026-01-05', closed: '2026-02-01', ...place(10) }),
  // No usable address: in no count.
  report({ created: '2026-05-01', place: null }),
  fixed('2026-03-01', '2026-03-29', { place: null }),
  fixed('2026-03-01', '2026-03-30', { place: null }),
  report({ created: '2026-12-23', status: 'duplicate', closed: '2026-12-23', ...place(8) }),
]
const summary = summarize(reports, '2026-12-25', GOAL)

test('dates say how new the data is and when we looked', () => {
  expect(summary).toMatchObject({ asOf: '2026-12-23', checkedAt: '2026-12-25' })
})

test('places are counted once, however many reports they have', () => {
  expect(summary.city).toMatchObject({ waiting: 3 })
  expect(summary.areas.A!.waiting).toBe(1)
  expect(summary.areas.B).toMatchObject({ waiting: 2, made: 2, madeBefore: 0, fixed: 0 })
  expect(summary.areas.C).toMatchObject({ waiting: 0, atGoal: 0 })
})

test("by location, a place counts once for the month and waits as long as its oldest open report", () => {
  const same = { place: '100 block of Canal St', district: 'B' as const }
  const { byLocation, byReport } = summarize([
    report({ ...same, created: '2024-01-01' }), report({ ...same, created: '2026-12-02' }), report({ ...same, created: '2026-12-20' }),
    report({ ...same, created: '2025-03-01', status: 'city_fixed', closed: '2026-12-01' }), report({ ...same, created: '2025-03-01', status: 'city_fixed', closed: '2026-12-03' }),
    report({ created: '2026-11-30', district: 'B', place: '200 block of Canal St', status: 'city_fixed', closed: '2026-11-30' }),
    report({ created: '2026-12-20', district: 'B', place: null }),
  ], '2026-12-25', GOAL)
  expect(byLocation.B).toEqual({ open: 1, ages: { new: 0, mid: 0, old: 1 }, typicalWait: 1084, made: 1, fixed: 1, closed: 1 })
  expect(byReport.areas.B).toMatchObject({ open: 4, made: 3, fixed: 2 })
  for (const area of 'ABCDE') expect(summary.byLocation[area]!.open).toBe(summary.areas[area]!.waiting)
  const waits = ['2026-12-20', '2026-12-10', '2026-11-20'].map((created, i) => report({ created, district: 'E', place: `${i + 1}00 block of Canal St` }))
  expect(summarize([...waits, report({ created: '2026-12-20', district: 'A' })], '2026-12-25', GOAL).byLocation.E).toMatchObject({ open: 3, ages: { new: 3 }, typicalWait: 10 })
  expect(byLocation.C).toEqual({ open: 0, ages: { new: 0, mid: 0, old: 0 }, typicalWait: 0, made: 0, fixed: 0, closed: 0 })
})

test('waiting when the goal began looks at that day, not at today', () => {
  expect(summary.city.atGoal).toBe(2)
})

test('the last 90 days and the 90 before them do not overlap', () => {
  // From September 25 on: places 4 and 5. Before that, from June 27: place 7, once.
  expect(summary.city).toMatchObject({ fixed: 2, fixedBefore: 1 })
})

test('D9: a place fixed since the goal counts once, from March 30 itself, and only if we can say where', () => {
  expect(summary.sinceGoal).toEqual({ from: GOAL, fixed: 4 })
})

test('since the goal starts on March 30 and not the day before', () => {
  expect(summarize([fixed('2026-03-01', '2026-03-30')], '2026-12-25', GOAL).sinceGoal.fixed).toBe(1)
  expect(summarize([fixed('2026-03-01', '2026-03-29')], '2026-12-25', GOAL).sinceGoal.fixed).toBe(0)
})

test('Scoreboard counts reports, even those with no place we can name', () => {
  // Open: two at place 1, one each at 2 and 3, and one with no place.
  expect(summary.byReport.city).toEqual({
    open: 5, ages: { new: 2, mid: 2, old: 1 }, typicalWait: 31, made: 2, fixed: 0, closed: 1,
  })
  expect(summary.byReport.areas.B).toMatchObject({ open: 2, ages: { new: 1, mid: 1, old: 0 } })
  expect(summary.byReport.areas.C).toEqual({ open: 0, ages: { new: 0, mid: 0, old: 0 }, typicalWait: 0, made: 0, fixed: 0, closed: 0 })
  expect(summary.byReport.stages).toEqual({ pending: 0, inspected: 0, other: 5 })
})

test('the chart is the last eight quarters, each report in the quarter it was made and the quarter it was closed', () => {
  const { quarters } = summary.byReport
  expect(quarters.map(({ start }) => start)).toEqual(
    ['2025-01-01', '2025-04-01', '2025-07-01', '2025-10-01', '2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01'])
  expect(quarters.slice(4)).toMatchObject([
    { made: 3, fixed: 2, other: 1 }, { made: 1, fixed: 1, other: 0 }, { made: 3, fixed: 3, other: 0 }, { made: 8, fixed: 2, other: 3 },
  ])
})

test('the totals leave out reports from before 2023, and say how many are still open', () => {
  const older = [report({ created: '2022-12-31', ...place(1) }), fixed('2022-12-31', '2026-12-20', place(20)), report({ created: '2019-07-01', place: null })]
  const now = summarize([...reports, ...older], '2026-12-25', GOAL)
  // Only the backlog and its pace cover every open report.
  expect(now.byReport).toEqual({ ...summary.byReport, older: 2, olderFixed: 1, backlog: now.byReport.backlog, pace: now.byReport.pace })
  expect(now.byReport.backlog[0]).toEqual({ date: '2022-12-31', open: 3 })
  expect(now.byReport.backlog.at(-1)).toEqual({ date: '2026-12-23', open: summary.byReport.city.open + 2 })
  expect([now.city, now.areas, now.sinceGoal]).toEqual([summary.city, summary.areas, summary.sinceGoal])
  // Tomorrow's check still covers everything.
  expect(now.check.total).toBe(reports.length + 3)
})

// One place, on each side of every edge. The data is as of December 23, 2026.
const alone = (...list: Report[]) =>
  summarize([...list, report({ created: '2026-12-23', status: 'duplicate', closed: '2026-12-23', ...place(99) })], '2026-12-25', GOAL)

test('the 90-day windows start and end on the right day', () => {
  const made = (created: string) => (({ made, madeBefore }) => [made, madeBefore])(alone(report({ created })).city)
  const closed = (day: string) => (({ fixed, fixedBefore }) => [fixed, fixedBefore])(alone(fixed('2026-01-01', day)).city)
  for (const [day, counts] of [['2026-09-25', [1, 0]], ['2026-09-24', [0, 1]], ['2026-06-27', [0, 1]], ['2026-06-26', [0, 0]]] as const) {
    // The closing report itself was made on December 23, so it adds one.
    expect(made(day)).toEqual([counts[0] + 1, counts[1]])
    expect(closed(day)).toEqual(counts)
  }
})

test('waiting when the goal began: reported by that day, and not closed until after it', () => {
  const waited = (created: string, closed: string) => alone(fixed(created, closed)).city.atGoal
  expect([waited('2026-03-30', '2026-03-31'), waited('2026-03-31', '2026-04-02'), waited('2026-03-01', '2026-03-30')]).toEqual([1, 0, 0])
})

test('a report turns purple after 365 days', () => {
  expect(alone(report({ created: '2025-12-23' })).byReport.city.ages).toEqual({ new: 0, mid: 1, old: 0 })
  expect(alone(report({ created: '2025-12-22' })).byReport.city.ages).toEqual({ new: 0, mid: 0, old: 1 })
})

test('90 days: made 90 to 179 days ago, fixed by day 90, and duplicates left out', () => {
  const in90 = (...list: Report[]) => (({ due, fixed }) => [due, fixed])(alone(...list).byReport.in90)
  expect([in90(report({ created: '2026-09-24' })), in90(report({ created: '2026-09-25' }))]).toEqual([[1, 0], [0, 0]])
  expect([in90(report({ created: '2026-06-27' })), in90(report({ created: '2026-06-26' }))]).toEqual([[1, 0], [0, 0]])
  expect([in90(fixed('2026-07-01', '2026-09-29')), in90(fixed('2026-07-01', '2026-09-30'))]).toEqual([[1, 1], [1, 0]])
  expect(in90(report({ status: 'duplicate', created: '2026-07-01', closed: '2026-07-02' }))).toEqual([0, 0])
})

test('a quarter and a month change on their first day, and a reopened report is not closed', () => {
  const last = (over: Partial<Report>) => alone(report(over)).byReport
  expect(last({ status: 'city_fixed', created: '2026-09-01', closed: '2026-09-30' }).quarters.slice(6)).toMatchObject([{ made: 1, fixed: 1 }, { fixed: 0 }])
  expect(last({ status: 'city_fixed', created: '2026-09-01', closed: '2026-10-01' }).quarters.slice(6)).toMatchObject([{ made: 1, fixed: 0 }, { fixed: 1 }])
  // The closing report was also made and closed on December 23, as a duplicate.
  expect(last({ status: 'city_fixed', created: '2026-11-30', closed: '2026-12-01' }).city).toMatchObject({ made: 1, fixed: 1, closed: 2 })
  expect(last({ status: 'open', created: '2026-11-30', closed: '2026-12-01' }).city).toMatchObject({ open: 1, fixed: 0, closed: 1 })
})

test('the backlog has every month end since 2022, then today, and only what was open that day', () => {
  const { backlog } = alone(fixed('2022-06-01', '2023-02-28'), fixed('2024-02-29', '2024-03-01'), report({ status: 'duplicate', created: '2021-01-01' })).byReport
  expect(backlog.map(({ date }) => date).slice(0, 4)).toEqual(['2022-12-31', '2023-01-31', '2023-02-28', '2023-03-31'])
  expect(backlog.slice(-2).map(({ date }) => date)).toEqual(['2026-11-30', '2026-12-23'])
  expect(backlog).toHaveLength(49)
  // Closed on the last day of a month, so not open at its end. With no closing date, never open.
  expect(backlog.filter(({ open }) => open)).toEqual([{ date: '2022-12-31', open: 1 }, { date: '2023-01-31', open: 1 }, { date: '2024-02-29', open: 1 }])
  // Closed the day after the newest report was made, so not open now.
  expect(alone(fixed('2026-12-01', '2026-12-24')).byReport.backlog.at(-1)).toEqual({ date: '2026-12-23', open: 0 })
  // Data that ends on a month's last day counts it once.
  expect(summarize([report({ created: '2023-01-31' })], '2023-02-01', GOAL).byReport.backlog.map(({ date }) => date)).toEqual(['2022-12-31', '2023-01-31'])
})

const several = (many: number, one: () => Report) => Array.from({ length: many }, one)
test('the pace is reports of any age made and closed each week, over the last 90 days', () => {
  const old = { created: '2021-05-01' }
  const pace = (...list: Report[]) => alone(...list).byReport.pace
  // 90 closed in 90 days, and the closing report was made and closed too.
  expect(pace(...several(90, () => fixed(old.created, '2026-10-01')), ...several(180, () => report(old)))).toEqual({ recent: { made: 0, closed: 7 } })
  // Day 90 counts, day 91 doesn't.
  const closed = (day: string) => pace(...several(89, () => fixed(old.created, day)), report(old)).recent.closed
  expect([closed('2026-09-25'), closed('2026-09-24')]).toEqual([7, 0])
})

test('closings use the city\'s words, for the same eight quarters as the chart', () => {
  const as = (detail: string, closed: string, status: Report['status'] = 'closed_other') => report({ status, detail, created: '2024-01-01', closed })
  const { closings, quarters } = alone(as('Resolved', '2025-01-01', 'city_fixed'), as('Resolved', '2024-12-31', 'city_fixed'), as('Duplicate Request', '2026-01-01', 'duplicate'),
    as('Referred to External Agency', '2026-01-01', 'sent_elsewhere'), as('Referred to Property Owner', '2026-01-01', 'sent_elsewhere'), as('Reopen', '2026-01-01', 'open')).byReport
  // The other two: sent to the owner, and the closing report, whose words are just "Closed".
  expect(closings).toEqual({ Resolved: 1, 'Duplicate Request': 1, 'Referred to External Agency': 1, other: 2 })
  expect(quarters.reduce((total, { fixed, other }) => total + fixed + other, 0)).toBe(5)
})

test('fixes this quarter for reports over a year old are counted apart', () => {
  expect(alone(fixed('2025-10-31', '2026-10-31')).byReport.oldFixes).toBe(0)
  expect(alone(fixed('2025-10-30', '2026-10-31')).byReport.oldFixes).toBe(1)
  expect(alone(fixed('2025-01-01', '2026-09-30')).byReport.oldFixes).toBe(0)
})

test('Scoreboard numbers add up: waits and city status to open, districts to no more than the city', () => {
  const { city, stages, areas } = summary.byReport
  const sum = (values: object) => Object.values(values).reduce((total: number, value) => total + value, 0)
  expect([sum(city.ages), sum(stages)]).toEqual([city.open, city.open])
  expect(Object.values(areas).reduce((total, { open }) => total + open, 0)).toBeLessThanOrEqual(city.open)
})

test('S6: the totals match the places the site lists, before and after New Year', () => {
  for (const [list, day] of [[reports, '2026-12-25'], [[...reports, report({ created: '2027-01-02' })], '2027-01-03']] as const) {
    const totals = summarize([...list], day, GOAL)
    const shown = current(toSpots(published([...list], day), totals.asOf), totals.asOf).filter(({ open }) => open.length)
    expect(shown).toHaveLength(totals.city.waiting)
    for (const [area, { waiting }] of Object.entries(totals.areas))
      expect(shown.filter(({ lead }) => lead.district === area)).toHaveLength(waiting)
  }
})

test('published reports are the open ones plus everything since January 1 of last year, by number', () => {
  const kept = published(reports, '2027-01-01')
  expect(kept).toHaveLength(17)
  expect(published([fixed('2024-01-01', '2025-12-31')], '2027-01-01')).toEqual([])
  expect(kept.map(({ id }) => id)).toEqual(kept.map(({ id }) => id).sort())
})

test('each hold rule works alone, just past its limit and not at it', () => {
  const check = { total: 1000, status: { open: 400 }, district: { A: 200 }, has: { mapPoint: 900, closingDate: 600 }, notListed: 70 }
  const problems = (over: object) => oddChanges({ check } as never, { check: { ...check, ...over } } as never)
  expect(problems({})).toEqual([])
  expect(problems({ total: 981 })).toEqual([])
  expect(problems({ total: 980 })).toHaveLength(1)
  expect(problems({ status: { open: 460 } })).toEqual([])
  expect(problems({ status: { open: 461 } })).toHaveLength(1)
  expect(problems({ district: { A: 250 } })).toEqual([])
  expect(problems({ district: { A: 149 } })).toHaveLength(1)
  expect(problems({ has: { mapPoint: 700, closingDate: 600 } })).toHaveLength(1)
  expect(problems({ notListed: 120 })).toEqual([])
  expect(problems({ notListed: 121 })).toHaveLength(1)
})

test('the usual wait is when half were resolved, counting open ones only as long as we could watch them', () => {
  const usual = (...list: Report[]) => summarize(list, '2026-12-25', GOAL).usualWait.A
  const newest = report({ created: '2026-12-23', status: 'duplicate' })
  const slow = [fixed('2026-01-01', '2026-01-11'), fixed('2026-01-01', '2026-04-11'), report({ created: '2026-01-01' }), report({ created: '2026-01-01' })]
  expect(usual(newest, ...slow)).toBe(100)
  // One more still open, and fewer than half have been resolved.
  expect(usual(newest, ...slow, report({ created: '2026-01-01' }))).toBeNull()
  // Closed another way on day 20: it counts until then, and never as resolved.
  expect(usual(newest, slow[0]!, slow[1]!, report({ created: '2026-01-01', status: 'closed_other', closed: '2026-01-21' }), report({ created: '2026-01-01' }))).toBe(100)
  // A duplicate open most of the year doesn't stretch the wait.
  expect(usual(newest, ...slow, report({ created: '2026-01-01', status: 'duplicate', closed: '2026-12-01' }))).toBe(100)
  // Duplicates, reports made over two years ago, and closings with no date count for nothing.
  expect(usual(newest, ...slow, report({ created: '2026-01-01', status: 'duplicate', closed: '2026-01-02' }), fixed('2024-12-01', '2024-12-02'), report({ created: '2026-01-01', status: 'city_fixed' }))).toBe(100)
})

test('today is the date in New Orleans, which is still yesterday in the evening there', () => {
  vi.useFakeTimers({ now: new Date('2027-01-02T03:00:00Z') })
  expect(today()).toBe('2027-01-01')
  vi.useRealTimers()
})
