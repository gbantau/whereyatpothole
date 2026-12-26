// The only door out for city data. Nothing from a raw row leaves memory except what this file returns.
import places from '../data/places.json' with { type: 'json' }
import streetNotes from '../data/streets.json' with { type: 'json' }
import { lastDay } from '../src/data.ts'
import { distance } from '../src/search.ts'

/** Blocks the owner looked up by hand, by request number. */
const ANSWERS: Record<string, string> = places

export type Row = Partial<Record<(typeof FIELDS)[number], string>>
export type StreetRow = Partial<Record<'centerlineid' | 'fullnameabv' | 'fromleft' | 'toleft' | 'fromright' | 'toright', string>> & {
  the_geom?: { coordinates: Point[][] }
}
export type Status = 'open' | 'city_fixed' | 'sent_elsewhere' | 'duplicate' | 'closed_other'
export type Report = {
  id: string
  district: string | null
  place: string | null
  kind: 'block' | 'intersection' | null
  lat: number | null
  lon: number | null
  status: Status
  /** The city's Status, word for word. Its Request Status if that is blank or new to us. */
  detail: string
  created: string
  closed: string | null
  /** The day the city last changed a report that is still open. */
  updated?: string
  /** Who has it, when the city says. */
  agency?: 'Public Works' | 'Sewerage & Water Board'
}
type Point = [lon: number, lat: number]
export type Piece = { id: number; name: string; hundred: number; line: Point[]; length: number }
export type Streets = { names: Map<string, string>; blocks: Map<string, Point>; pieces: Piece[] }

export const FIELDS = [
  'service_request',
  'request_reason',
  'request_status',
  'status',
  'date_created',
  'case_close_date',
  'date_modified',
  'responsible_agency',
  'address_councildis',
  'final_address',
  'latitude',
  'longitude',
] as const

const OPEN_LABELS = ['Pending', 'Inspected', 'Reviewed', 'Scheduled', 'Need Further Information from Resident', 'Reopen']
const CLOSED_LABELS: Record<string, Status> = {
  Resolved: 'city_fixed',
  'Referred to External Agency': 'sent_elsewhere',
  'Referred to Property Owner': 'sent_elsewhere',
  'Referred to Risk Management': 'sent_elsewhere',
  'Wrong Agency': 'sent_elsewhere',
  'Duplicate Request': 'duplicate',
  'Duplicate Case': 'duplicate',
  'Not Enough Information- Resubmittal Required': 'closed_other',
  'Captured by Project': 'closed_other',
  'Invalid Case': 'closed_other',
  Unfounded: 'closed_other',
  'Question Answered': 'closed_other',
  Inspected: 'closed_other',
  Reviewed: 'closed_other',
}
const ID = /^(\d{4}-\d{6,7}|\d{12})$/
const DATE = /^\d{4}-\d\d-\d\dT/

export const simple = (text = '') =>
  text.normalize('NFD').toUpperCase().replace(/[.'\u0300-\u036f]/g, '').replace(/\bSAINT\b/g, 'ST').replace(/\s+/g, ' ').trim()

export const isKnownLabel = (label = 'Pending') => OPEN_LABELS.includes(label) || Object.hasOwn(CLOSED_LABELS, label)

export function meters([lon1, lat1]: Point, [lon2, lat2]: Point) {
  return Math.hypot((lon1 - lon2) * 96_300, (lat1 - lat2) * 111_320)
}

/** How far a point is from the nearest part of a street. */
function metersTo(line: Point[], point: Point) {
  return Math.min(...line.slice(1).map((end, i) => {
    const start = line[i]!
    const [x, y] = [(end[0] - start[0]) * 96_300, (end[1] - start[1]) * 111_320]
    const along = ((point[0] - start[0]) * 96_300 * x + (point[1] - start[1]) * 111_320 * y) / (x * x + y * y || 1)
    const part = Math.max(0, Math.min(1, along))
    return meters(point, [start[0] + (end[0] - start[0]) * part, start[1] + (end[1] - start[1]) * part])
  }))
}

const lengthOf = (line: Point[]) => line.slice(1).reduce((sum, point, i) => sum + meters(line[i]!, point), 0)

function middle(line: Point[], left = lengthOf(line) / 2): Point {
  for (const [i, end] of line.slice(1).entries()) {
    const start = line[i]!
    const step = meters(start, end)
    if (step >= left && step > 0) {
      const part = left / step
      return [start[0] + (end[0] - start[0]) * part, start[1] + (end[1] - start[1]) * part]
    }
    left -= step
  }
  return line[0]!
}

/** The city's street file: every real street name, and the middle of each block. */
export function readStreets(rows: StreetRow[]): Streets {
  const names = new Map(streetNotes.missing.map((name) => [simple(name), name]))
  const longest = new Map<string, Point[]>()
  const pieces: Piece[] = []
  for (const { centerlineid, fullnameabv, fromleft, toleft, fromright, toright, the_geom } of rows) {
    if (!fullnameabv) continue
    const name = simple(fullnameabv)
    names.set(name, fullnameabv.replace(/\bSaint\b/g, 'St').replace(/\s+/g, ' ').trim())
    const numbers = [fromleft, toleft, fromright, toright].map(Number).filter((n) => n > 0)
    const line = the_geom?.coordinates.toSorted((a, b) => lengthOf(b) - lengthOf(a))[0]
    const hundred = Math.floor(Math.min(...numbers) / 100)
    if (line) pieces.push({ id: Number(centerlineid), name, hundred, line, length: lengthOf(line) })
    if (!numbers.length || !line) continue
    const block = `${hundred} ${name}`
    if (lengthOf(line) > lengthOf(longest.get(block) ?? [])) longest.set(block, line)
  }
  return { names, pieces, blocks: new Map([...longest].map(([block, line]) => [block, middle(line)])) }
}

// Words that many street names share, so they say nothing about which street it is.
const COMMON = /^(ST|AVE|BLVD|DR|RD|CT|PL|LN|HWY|PKWY|WAY|CIR|TER|EXPY|LOOP|ALY|SQ|N|S|E|W)$/

/** The same word, or a longer one with one letter wrong, missing or added, or two swapped. */
const alike = (a: string, b: string) => a === b || (b.length >= 5 && distance(a, b) <= 1)

/** The middle of the block. When the street file has no such block near the city's point, the middle of the closest stretch
 *  of that street, so never a house. */
function blockPin(hundred: number, name: string, own: Point | null, { blocks, pieces }: Streets): Point | null {
  const block = blocks.get(`${hundred} ${name}`) ?? null
  if (!own || (block && meters(block, own) <= 300)) return block
  const [best] = pieces.filter((piece) => piece.name === name).flatMap(({ line, length }) => {
    const parts = Math.ceil(length / 200)
    return Array.from({ length: parts }, (_, i) => middle(line, (length * (i + 0.5)) / parts))
  }).sort((a, b) => meters(a, own) - meters(b, own))
  return best && meters(best, own) <= 300 ? best : block
}

const blockName = (hundred: number, street: string) => `${hundred ? `${hundred}00 block` : 'First block'} of ${street}`

const SHORT: Record<string, string> = { STREET: 'ST', ROAD: 'RD', AVENUE: 'AVE', DRIVE: 'DR', BOULEVARD: 'BLVD', COURT: 'CT', PLACE: 'PL', LANE: 'LN' }
/** A street the way the city's street file writes it, so "BURKE ROAD" is "BURKE RD". */
const known = (street: string, { names }: Streets) =>
  [street, street.replace(/(?<= )[A-Z]+$/, (word) => SHORT[word] ?? word)].find((name) => names.has(name))

const has = (text: string, name: string) => ` ${text} `.includes(` ${name} `)

/** Where two streets meet, or null when they don't. 30 meters allows for a neutral ground. */
function crossing(a: Point[][], b: Point[][]): Point | null {
  const along = a.flatMap((line) => line.slice(1).flatMap((end, i) => Array.from({ length: 21 }, (_, step): Point =>
    [line[i]![0] + (end[0] - line[i]![0]) * step / 20, line[i]![1] + (end[1] - line[i]![1]) * step / 20])))
  const [best] = along.map((point) => ({ point, away: Math.min(...b.map((line) => metersTo(line, point))) })).sort((x, y) => x.away - y.away)
  return best && best.away <= 30 ? best.point : null
}

/** When the text isn't an exact address, the city's own map point says where it is, and the text helps pick the street.
 *  How often it is right is in docs/data.md. The city's point itself is never published: it can be someone's house. */
function locateByPoint(text: string, own: Point, streets: Streets) {
  const { names, blocks, pieces } = streets
  const lines = (name: string) => pieces.filter((piece) => piece.name === name && metersTo(piece.line, own) <= 150).map(({ line }) => line)
  const words = text.replace(/[^A-Z0-9 ]/g, ' ').split(' ')
  const near = new Map<string, Piece & { away: number; rank: number }>()
  for (const piece of pieces) {
    if (meters(piece.line[0]!, own) > piece.length + 150) continue
    const away = metersTo(piece.line, own)
    if (away > 150 || away >= (near.get(piece.name)?.away ?? 151)) continue
    const key = piece.name.split(' ').filter((word) => !COMMON.test(word))
    const said = key.length > 0 && (key.every((word) => words.some((typed) => alike(typed, word))) || words.includes(key.join('')))
    // The whole name in the text comes first, then a freeway, which runs over other streets, then part of a name.
    const rank = has(text, piece.name) ? (!/^INTERSTATE \d+$/.test(piece.name) ? 0 : has(text, 'SERVICE') ? 2 : 1) : said ? 2 : 3
    // A street the text names may be a little farther off, if it has a block to point to.
    if (away <= 60 || (rank < 3 && Number.isFinite(piece.hundred))) near.set(piece.name, { ...piece, away, rank })
  }
  const [first, ...others] = [...near.values()].sort((a, b) => a.rank - b.rank || a.away - b.away)
  // The text plainly names a street, but the point is somewhere else. One of them is wrong.
  if (!first || (first.rank > 1 && [...names.keys()].some((name) => has(text, name)))) return null
  const house = text.match(/^(\d{1,5})(?:[A-Z]|-\d+)? /)
  if (!house) for (const other of others) {
    if (other.rank === 3 && (first.away > 25 || other.away > 25)) continue
    const point = first.name.replace(/^[NSEW] /, '') === other.name.replace(/^[NSEW] /, '') ? null : crossing(lines(first.name), lines(other.name))
    if (point || other.rank < 2) return { place: [names.get(first.name)!, names.get(other.name)!].sort().join(' at '), kind: 'intersection' as const, point: point ?? blockPin(NaN, first.name, own, streets) }
  }
  // With no street in the text, one has to be clearly the closest. At a corner house it may not be the right one.
  if (first.rank === 3 && others[0] && others[0].away <= first.away * 2) return null
  const typed = house && Math.floor(Number(house[1]) / 100)
  const hundred = typed !== null && (first.rank < 3 || blocks.has(`${typed} ${first.name}`)) ? typed : first.hundred
  if (!Number.isFinite(hundred)) return null
  return { place: blockName(hundred, names.get(first.name)!), kind: 'block' as const, point: blockPin(hundred, first.name, own, streets) }
}

function locate(address: string | undefined, own: Point | null, streets: Streets, cityText: boolean) {
  const { names, pieces } = streets
  const typed = simple(address?.replaceAll(',', ' '))
    .replace(/ NEW ORLEANS (LA|LOUISIANA)\b.*$/, '')
    .replace(/\bI[- ]?(10|610)\b/g, 'INTERSTATE $1')
  const text = Object.entries(streetNotes.renamed).reduce((name, [old, now]) => name.replace(new RegExp(`\\b${old}\\b`), now), typed)
  const house = text.match(/^(\d{1,5}) (?:(?:BLOCK|BLK) (?:OF )?)?(.+)$/)
  const street = house && known(house[2]!, streets)
  if (street) {
    const hundred = Math.floor(Number(house[1]) / 100)
    return { place: blockName(hundred, names.get(street)!), kind: 'block' as const, point: blockPin(hundred, street, own, streets) }
  }
  const parts = text.replace(/^& /, '').split(' & ')
  const real = parts.flatMap((name) => known(name, streets) ?? [])
  const lines = (name: string) => pieces.filter((piece) => piece.name === name).map(({ line }) => line)
  // A street renamed in part may no longer reach the corner.
  const nearest = () => own && (real.map((name) => blockPin(NaN, name, own, streets)).find(Boolean) ?? null)
  if (parts.length === 2 && real.length === 2) {
    // The city's point is used only right at the corner. Farther off, or for an address looked up by hand, it can be someone's house.
    const near = cityText && own && real.every((name) => lines(name).some((line) => metersTo(line, own) <= 30))
    const point = near ? own : crossing(lines(real[0]!), lines(real[1]!)) ?? nearest()
    return { place: real.map((name) => names.get(name)!).sort().join(' at '), kind: 'intersection' as const, point }
  }
  // Only a street, with no pin. One that starts with "&" often comes from the city's system, not from the person, so it says nothing.
  const only = real[0] && !text.startsWith('& ') ? { place: names.get(real[0])!, kind: 'block' as const, point: null } : { place: null, kind: null, point: null }
  return (own && locateByPoint(text, own, streets)) ?? only
}

/** Two points, 44 meters apart, that 311 uses for a report with no location. The district it adds comes from the point, not the report. */
const isStandIn = ({ latitude, longitude }: Row) => meters([Number(longitude), Number(latitude)], [-90.04691, 30.03371]) < 50

export function cityPoint({ latitude, longitude }: Row): Point | null {
  const [lat, lon] = [Number(latitude), Number(longitude)]
  return lat >= 29.86 && lat <= 30.2 && lon >= -90.15 && lon <= -89.6 ? [lon, lat] : null
}

const round = (degrees: number) => Math.round(degrees * 1e5) / 1e5

function toReport(row: Row, streets: Streets, today: string, toWaterBoard: Set<string>): Report {
  const answer = ANSWERS[row.service_request!]
  const lost = isStandIn(row)
  const { place, kind, point } = locate(answer ?? row.final_address, lost ? null : cityPoint(row), streets, !answer)
  const label = row.status ?? ''
  const open = row.request_status === 'Pending' || label === 'Reopen'
  const created = row.date_created!.slice(0, 10)
  const closed = open ? undefined : row.case_close_date?.slice(0, 10)
  const status = open ? 'open' : Object.hasOwn(CLOSED_LABELS, label) ? CLOSED_LABELS[label]! : 'closed_other'
  const updated = open && DATE.test(row.date_modified ?? '') ? row.date_modified!.slice(0, 10) : ''
  return {
    id: row.service_request!,
    district: !lost && /^[A-E]$/.test(row.address_councildis ?? '') ? row.address_councildis! : null,
    place,
    kind,
    lat: point && round(point[1]),
    lon: point && round(point[0]),
    status,
    detail: isKnownLabel(label) ? label : row.request_status!,
    created,
    closed: closed ? (closed < created ? created : closed) : null,
    ...(updated >= created && updated <= today && { updated }),
    // 311 names Public Works even on reports it sent on. Only Public Works' own list says when that was to the water board.
    ...(open && row.responsible_agency === 'Department of Public Works' && { agency: 'Public Works' }),
    ...(!open && label === 'Referred to External Agency' && toWaterBoard.has(row.service_request!.split('-')[1]!) && { agency: 'Sewerage & Water Board' }),
  }
}

/** The report numbers in Public Works' list of what it sent to the water board. It leaves the year off most of them. */
export const reportNumbers = (rows: { attributes?: { RequestID_311?: unknown } }[]) =>
  new Set(rows.flatMap(({ attributes }) => String(attributes?.RequestID_311).match(/\b\d{6,7}\b/g) ?? []))

export function clean(rows: Row[], streets: Streets, today: string, toWaterBoard = new Set<string>()): Report[] {
  const bad = rows.filter(
    (row) =>
      row.request_reason !== 'Pothole' ||
      !['Pending', 'Closed'].includes(row.request_status ?? '') ||
      !ID.test(row.service_request ?? '') ||
      !DATE.test(row.date_created ?? '') ||
      (row.case_close_date && !DATE.test(row.case_close_date)),
  )
  if (bad.length) throw new Error(`${bad.length} of ${rows.length} rows are not potholes, or lack a number, state or date`)
  return rows.map((row) => toReport(row, streets, today, toWaterBoard))
    .filter(({ created, closed }) => created <= today && (closed ?? '') <= today)
    // In one order, so the totals and the site settle ties alike.
    .sort((a, b) => (a.id < b.id ? -1 : 1))
}

export const PROJECT_FIELDS = ['segmentid', 'project_name', 'current_phase', 'startqtr', 'endqtr'] as const
export type ProjectRow = Partial<Record<(typeof PROJECT_FIELDS)[number], string>>
/** A city street project with dates. A date is a day, or a quarter the way the city writes it. */
export type Project = { name: string; phase: string; start: string; end: string }
const QUARTER = /^(?:Jan-Mar|Apr-Jun|Jul-Sep|Oct-Dec) \d{4}$/
const projectDate = (text = '') =>
  QUARTER.test(text) ? text : text.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, '$3-$1-$2').match(/^\d{4}-\d\d-\d\d$/)?.[0]
// The name is the city's own text, so anything like an email or a house number is left out.
const isProjectName = (name = '') => /^[\w .,&()/#'-]{3,120}$/.test(name) && !/(?<![A-Z\d])\d{2,5} +[A-Z]/i.test(name)

/** A project row with nothing private and real dates, or null. */
export function cleanProject({ project_name, current_phase: phase, startqtr, endqtr }: ProjectRow, today: string): Project | null {
  const [name, start, end] = [project_name?.replace(/\s+/g, ' ').trim(), projectDate(startqtr), projectDate(endqtr)]
  if (!name || !isProjectName(name) || !start || !end) return null
  // A plan whose end has passed is out of date. Late construction still shows, with the city's own dates.
  return phase === 'Construction' || (phase === 'Planned' && lastDay(end) >= today) ? { name, phase, start, end } : null
}
