// The daily job: fetch, clean, check, write. It prints counts and our own messages, never city text.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { addDays, isCounted, today } from '../src/data.ts'
import { FIELDS, PROJECT_FIELDS, cityPoint, clean, isKnownLabel, readStreets, reportNumbers, type ProjectRow, type Report, type Row, type StreetRow } from './clean.ts'
import { toProjects } from './projects.ts'
import { oddChanges, published, summarize, type Summary } from './summarize.ts'

const LIMIT = 50_000
export const POTHOLES =
  "request_reason='Pothole' AND (request_status='Pending' OR date_created>='2020-01-01' OR case_close_date>='2020-01-01')"
const { weeklyGoals } = JSON.parse(readFileSync(new URL('../data/city-counts.json', import.meta.url), 'utf8')) as { weeklyGoals: { from: string }[] }

export async function fetchRows<T>(what: string, dataset: string, select: string, where?: string): Promise<T[]> {
  const url = new URL(`https://data.nola.gov/resource/${dataset}.json`)
  url.search = new URLSearchParams({ $select: select, $order: ':id', $limit: String(LIMIT), ...(where && { $where: where }) }).toString()
  // Node's own error for bad JSON quotes the data, so never let it through.
  const rows = await fetch(url, { signal: AbortSignal.timeout(90_000) })
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null)
  if (!Array.isArray(rows)) throw new Error(`${what}: no usable reply from the city`)
  console.log(`${what}: ${rows.length} rows`)
  if (rows.length >= LIMIT) throw new Error(`${what}: reached the row limit, so some may be missing`)
  return rows
}

/** Public Works' own list says which reports it sent to the water board. Only their numbers are asked for. Its notes name staff.
 *  Extra detail, so losing it doesn't stop the update. */
async function sentToWaterBoard() {
  const url = new URL('https://maps.nola.gov/server/rest/services/OpenGov/OpenGov_Requests/MapServer/0/query')
  url.search = new URLSearchParams({
    where: "ResponseNotes LIKE '%Referred to SWB%'", outFields: 'RequestID_311', orderByFields: 'OBJECTID DESC', returnGeometry: 'false', f: 'json',
  }).toString()
  const reply = await fetch(url, { signal: AbortSignal.timeout(30_000) }).then((response) => response.json()).catch(() => null)
  const numbers = reportNumbers(Array.isArray(reply?.features) ? reply.features : [])
  console.log(numbers.size ? `Sent to the water board: ${numbers.size} numbers` : "Warning: no usable list of what went to the water board")
  if (reply?.exceededTransferLimit) console.log('Warning: the water board list is cut off, so its oldest are missing')
  return numbers
}

/** A second look at the output, so a mistake in clean.ts can't publish a name. */
export function assertNothingPrivate(reports: Report[], names: Set<string>) {
  const safe = ({ place }: Report) => {
    if (!place) return true
    const block = place.match(/^(?:First|\d{1,3}00) block of (.+)$/)
    return (block ? [block[1]!] : place.split(' at ')).every((name) => names.has(name))
  }
  const bad = reports.filter((report) => !safe(report)).length
  if (bad) throw new Error(`${bad} places are not a block or corner on a known street`)
}

async function update(folder: string, today: string, acceptReason: string) {
  const streetRows = await fetchRows<StreetRow>(
    'Street file', 'fdkj-rjrv', 'centerlineid,fullnameabv,fromleft,toleft,fromright,toright,the_geom',
  )
  if (streetRows.length < 25_000) throw new Error('Street file: too few rows')
  const rows = await fetchRows<Row>('311', '2jgv-pqrq', FIELDS.join(), POTHOLES)
  if (!rows.length) throw new Error('311: empty reply')
  if (rows.filter(cityPoint).length < rows.length * 0.9) throw new Error('311: too few map points')

  const streets = readStreets(streetRows)
  const reports = clean(rows, streets, today, await sentToWaterBoard())
  assertNothingPrivate(reports, new Set(streets.names.values()))
  // Extra detail, so the city dropping this table doesn't stop the update. Pages then show only the link to its map.
  const projectRows = await fetchRows<ProjectRow>('Street projects', 'u5mk-y9z4', PROJECT_FIELDS.join(), "current_phase in('Planned','Construction')")
    .catch((error: Error) => void console.log(`Warning: ${error.message}`))
  const waiting = reports.filter((report) => report.status === 'open' && isCounted(report))
  const projects = toProjects(projectRows ?? [], waiting, streets, today)
  console.log(`${new Set(projects.flatMap(({ places }) => places)).size} waiting places are on ${projects.length} dated street projects`)
  // The totals and the checks need nothing older. A place's own page shows it all.
  const recent = reports.filter(({ status, created, closed }) => status === 'open' || created >= '2022-01-01' || (closed ?? '') >= '2022-01-01')
  const summary = summarize(recent, today, weeklyGoals[0]!.from)
  console.log(JSON.stringify(summary.check))
  console.log(`${rows.length - reports.length} rows are dated in the future, so they are left out`)
  console.log(`${rows.filter((row) => Number(row.latitude) && !cityPoint(row)).length} points are outside the city`)
  console.log(`${reports.filter(({ place, lat }) => place && !lat).length} listed places have no map point`)
  console.log(`${rows.filter(({ status }) => !isKnownLabel(status)).length} rows have a label we do not know`)

  const last = `${folder}/summary.json`
  const problems = existsSync(last) ? oddChanges(JSON.parse(readFileSync(last, 'utf8')) as Summary, summary) : []
  if (problems.length && !acceptReason) throw new Error(problems.join('\n'))
  if (problems.length) console.log(`Accepted by the owner: ${acceptReason}\n${problems.join('\n')}`)
  if (summary.asOf < addDays(today, -5))
    console.log(`Warning: the city's newest report is from ${summary.asOf}`)

  const { schema, asOf, checkedAt } = summary
  const current = new Set(published(reports, today))
  const lines = (list: object[]) => list.map((item) => JSON.stringify(item)).join(',\n')
  const save = (name: string, list: Report[], more = '') =>
    writeFileSync(`${folder}/${name}.json`, `${JSON.stringify({ schema, asOf, checkedAt }).slice(0, -1)},${more}"reports":[\n${lines(list)}\n]}\n`)
  mkdirSync(folder, { recursive: true })
  save('reports', [...current], `"projects":[\n${lines(projects)}\n],`)
  save('history', reports.filter((report) => !current.has(report)))
  writeFileSync(last, `${JSON.stringify(summary, null, 1)}\n`)
}

/** Returns false, and leaves the old files alone, if anything looks wrong. */
export const run = (folder: string, today: string, acceptReason: string) =>
  update(folder, today, acceptReason).then(() => true, (error: Error) => {
    console.error(`Held. The last good files stay.\n${error.message}`)
    return false
  })

// Held numbers can be accepted only in a run of main, where the owner approves it.
if (import.meta.main && !(await run('public/data', today(), process.env.GITHUB_REF === 'refs/heads/main' ? process.env.ACCEPT_REASON ?? '' : ''))) process.exitCode = 1
