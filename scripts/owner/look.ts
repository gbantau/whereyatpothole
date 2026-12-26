// What the owner's page shows: every column of every pothole row, and what the daily job makes of it. Stays in memory.
import places from '../../data/places.json' with { type: 'json' }
import { cityPoint, clean, isKnownLabel, meters, readStreets, type Report, type Row, type StreetRow } from '../../pipeline/clean.ts'
import { published, summarize } from '../../pipeline/summarize.ts'
import { current, isCounted, toSpots } from '../../src/data.ts'

export type City = Row & Record<string, unknown>
export type Column = { fieldName: string; name: string }

const USE: Record<string, string> = {
  service_request: 'Shown, as the 311 number',
  request_reason: 'Only used to check that the row is a pothole',
  request_status: 'Shown, as open or closed',
  status: 'Shown, as the status words',
  date_created: 'Shown, the day only',
  case_close_date: 'Shown, the day only',
  address_councildis: 'Shown, as the council district',
  final_address: 'Cleaned to a block or corner. The text can hold a name, so it is never shown',
  latitude: 'Helps find the block or corner. The exact point can be a house, so it is shown only when the address is a corner',
  longitude: 'Same as latitude',
  request_type: 'On this page only. The older and newer names for the same group of road requests',
  date_modified: 'On this page only. The last time the city changed the record. It does not say what changed',
  responsible_agency: 'On this page only. Who holds the report at the city, not who it was referred to',
  contractor: 'On this page only. Rarely filled in',
  contractor_action: 'On this page only. Rarely filled in',
  final_x: 'Not used. The same point as latitude and longitude, in another format',
  final_y: 'Not used. The same point as latitude and longitude, in another format',
  geocoded_column: 'Not used. The same point as latitude and longitude, in another format',
}

/** Where a visitor finds each report, by request number. */
function whereShown(reports: Report[], today: string) {
  const asOf = reports.reduce((latest, { created }) => (created > latest ? created : latest), '')
  const online = published(reports, today)
  const spots = toSpots(online.filter(isCounted), asOf)
  const where = new Map(online.map(({ id }) => [id, 'Search and its own page']))
  for (const { reports } of current(spots, asOf, false)) for (const { id } of reports) where.set(id, '"Not on the map" list')
  for (const { reports, point } of current(spots, asOf)) for (const { id } of reports) where.set(id, point ? 'Home map' : 'Home list, no pin')
  return where
}

const isStreetOnly = (place: string) => !/ (block of|at) /.test(place)

function placedBy(row: City, report: Report, streets: ReturnType<typeof readStreets>, today: string) {
  if (!report.place) return 'Not placed'
  if (Object.hasOwn(places, report.id)) return 'Looked up by hand'
  if (isStreetOnly(report.place)) return 'Street name only'
  // The text alone settles the name. Leaving out the map keeps this fast.
  const [textOnly] = clean([{ ...row, latitude: '0', longitude: '0' }], { ...streets, pieces: [] }, today)
  return textOnly?.place === report.place ? 'Address text' : "City's map point"
}

const DAY = 86_400_000
const since = (from: unknown, to: unknown) => Date.parse(String(to)) - Date.parse(String(from))

/** The places with the most reports made since 2022. Years apart, the counts would not compare fairly. */
function busiest(reports: Report[]) {
  const recent = reports.filter(({ place, created }) => place && !isStreetOnly(place) && created >= '2022-01-01')
  return [...Map.groupBy(recent, ({ place }) => place!)]
    .map(([place, all]) => {
      const count = (status: Report['status']) => all.filter((report) => report.status === status).length
      const districts = [...Map.groupBy(all, ({ district }) => district ?? 'none')].sort((a, b) => b[1].length - a[1].length)
      const newest = all.map(({ created }) => created).sort().at(-1)!
      return { place, district: districts.map(([name]) => name).join(', '), total: all.length, open: count('open'), fixed: count('city_fixed'), duplicate: count('duplicate'), newest }
    })
    .sort((a, b) => b.total - a.total || b.open - a.open)
    .slice(0, 20)
}

/** When the newest Resolved report at each house number was made. A block can hold several potholes, so only full addresses count. */
function lastFixes(tried: { row: City; report: Report | null }[]) {
  const fixes = new Map<string, string>()
  for (const { row, report } of tried) {
    const address = row.final_address?.toUpperCase().trim() ?? ''
    if (report?.status !== 'city_fixed' || !/^\d+ (?!BLK|BLOCK)/.test(address)) continue
    if (report.created > (fixes.get(address) ?? '')) fixes.set(address, report.created)
  }
  return fixes
}

function thingsToCheck(row: City, report: Report, fixes: Map<string, string>, today: string) {
  const own = cityPoint(row)
  return [
    !report.place && 'No place found',
    report.place && report.lat === null && 'No map pin',
    !own && 'City gave no usable map point',
    own && report.lat !== null && meters(own, [report.lon!, report.lat]) > 300 && "Our pin is over 300 m from the city's point",
    !report.district && 'No council district',
    !row.status && 'No status label',
    !isKnownLabel(row.status) && 'Status label we do not know',
    row.request_status === 'Closed' && !row.case_close_date && 'Closed with no closing date',
    row.request_status === 'Closed' && since(row.case_close_date, row.date_modified) >= DAY && 'Changed a day or more after closing',
    report.status === 'open' && since(report.created, today) > 30 * DAY && String(row.date_modified ?? '').slice(0, 10) === report.created && 'Open over 30 days, and not changed after its first day',
    report.status === 'open' && (fixes.get(row.final_address?.toUpperCase().trim() ?? '') ?? '') > report.created && 'Open, but a newer report at the same address is Resolved',
  ].filter((note) => typeof note === 'string')
}

export function look(rows: City[], columns: Column[], streetRows: StreetRow[], today: string, goalFrom: string) {
  const streets = readStreets(streetRows)
  // One at a time, so a row that would stop the daily job shows up here instead of stopping this page.
  const tried = rows.map((row) => {
    try {
      return { row, report: clean([row], streets, today)[0] ?? null, where: 'Left out: dated in the future' }
    } catch {
      return { row, report: null, where: 'Stops the daily update: not a pothole, or lacks a number, state or date' }
    }
  })
  const fixes = lastFixes(tried)
  const reports = tried.flatMap(({ report }) => report ?? [])
  const shown = whereShown(reports, today)
  return {
    busiest: busiest(reports),
    summary: summarize(reports, today, goalFrom),
    columns: columns.map(({ fieldName, name }) => {
      const values = rows.map((row) => row[fieldName]).filter((value) => value !== undefined && value !== '').map((value) => (typeof value === 'object' ? JSON.stringify(value) : String(value)))
      const counts = [...Map.groupBy(values, (value) => value)].map(([value, all]) => [value, all.length] as const)
      return {
        name,
        fieldName,
        use: USE[fieldName] ?? null,
        filled: fieldName.startsWith(':@') ? null : values.length,
        top: counts.length <= 30 ? counts.sort((a, b) => b[1] - a[1]) : [],
      }
    }),
    rows: tried.map(({ row, report, where }) => ({
      row,
      report,
      where: report ? (shown.get(report.id) ?? 'Its own page: older and closed') : where,
      placed: report ? placedBy(row, report, streets, today) : 'Not placed',
      check: report ? thingsToCheck(row, report, fixes, today) : [where],
    })),
  }
}
