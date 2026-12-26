import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { cityPoint, clean, readStreets, reportNumbers } from '../pipeline/clean.ts'
import { row, streets } from './city.ts'

const known = readStreets(streets)
const one = (over = {}) => clean([row(over)], known, '2027-01-31')[0]!
const { cases } = JSON.parse(readFileSync('tests/fixtures/addresses.json', 'utf8'))

describe('addresses', () => {
  test.each(cases as { city: string; place: string | null }[])('D1: $city', ({ city, place }) => {
    // With no map point, only an exact address is good enough.
    expect(one({ final_address: city ?? undefined, latitude: '0', longitude: '0' }).place).toBe(place)
  })

  test('D2: both ways round a corner are one spot', () => {
    const [a, b] = ['NAPOLEON AVE & S SARATOGA ST', 'S SARATOGA ST & NAPOLEON AVE']
    expect(one({ final_address: a }).place).toBe(one({ final_address: b }).place)
  })

  test('a street word spelled out is the same street', () => {
    expect(one({ final_address: '6012 BULLARD AVENUE' }).place).toBe('6000 block of Bullard Ave')
    expect(one({ final_address: 'NAPOLEON AVENUE & S SARATOGA STREET' }).place).toBe('Napoleon Ave at S Saratoga St')
  })

  test('a block gets its middle, never the point of the house', () => {
    expect(one()).toMatchObject({ kind: 'block', lat: 30.045, lon: -89.96 })
  })

  test('a block the street file lacks is pinned to the closest stretch of that street, but its own block comes first', () => {
    const piece = (fromleft: string, toright: string, north: number) =>
      ({ fullnameabv: 'Sullen Pl', fromleft, toleft: '', fromright: '', toright, the_geom: { coordinates: [[[-89.96, north], [-89.96, north + 0.001]]] } })
    const at = (final_address: string, rows = [piece('3044', '3199', 30.043)]) =>
      clean([row({ final_address })], readStreets(rows as typeof streets), '2027-01-31')[0]!
    expect(at('3112 SULLEN PL')).toMatchObject({ place: '3100 block of Sullen Pl', lat: 30.0435 })
    expect(at('3112 SULLEN PL', [piece('3101', '3199', 30.044), piece('3044', '3199', 30.043)]).lat).toBe(30.0445)
    // Over 300 meters away.
    expect(at('3112 SULLEN PL', [piece('3044', '3199', 30.06)]).lat).toBeNull()
    // A street the file lacks has a name but no pin.
    expect(at('2412 SCIENCE ST')).toMatchObject({ place: '2400 block of Science St', lat: null })
    expect(at('SCIENCE ST')).toMatchObject({ place: 'Science St', lat: null })
    // The city's system wrote this one.
    expect(at('& SCIENCE ST')).toMatchObject({ place: null, lat: null })
  })

  test('a corner keeps the point from the city, unless it is far enough off to be a house', () => {
    const at = (longitude: string) => one({ final_address: 'NAPOLEON AVE & S SARATOGA ST', longitude })
    expect(at('-89.9598')).toMatchObject({ kind: 'intersection', lat: 30.0438, lon: -89.9598 })
    // 58 meters from both streets, so it is pinned where they meet.
    expect(at('-89.9594')).toMatchObject({ place: 'Napoleon Ave at S Saratoga St', lon: -89.96 })
  })

  test('an exact block or corner needs no map point from the city, but an unknown block does', () => {
    expect(one({ final_address: '100 BULLARD AVE' })).toMatchObject({ place: '100 block of Bullard Ave', lat: expect.closeTo(30.044, 2) })
    expect(one({ final_address: '100 BULLARD AVE', latitude: '0' })).toMatchObject({ place: '100 block of Bullard Ave', lat: null, lon: null })
    for (const latitude of ['0', '30.0500']) expect(one({ latitude }).lat).toBe(30.045)
    const corner = { final_address: 'NAPOLEON AVE & CURRAN RD' }
    for (const latitude of ['0', '30.9', '30.0600']) expect(one({ ...corner, latitude })).toMatchObject({ place: 'Curran Rd at Napoleon Ave', lat: 30.043 })
  })
})

describe('the two points 311 uses when a report has no location', () => {
  const near: [number, number][] = [[-90.04691, 30.03], [-90.04691, 30.036]]
  const map = readStreets([...streets, { fullnameabv: 'Example Dr', fromleft: '2000', toleft: '2098', fromright: '', toright: '', the_geom: { coordinates: [near] } }])
  const at = (final_address: string, latitude = '30.033708140544253', longitude = '-90.04691121641315') =>
    clean([row({ latitude, longitude, address_councildis: 'D', final_address })], map, '2027-01-31')[0]!
  const nowhere = { place: null, lat: null, district: null }

  test.each(['NEW ORLEANS, LA', '2012 PAT EXAMPLE', ' & BALDWIN ST'])('never place a report, or give it a district: %s', (text) => {
    expect(at(text)).toMatchObject(nowhere)
    expect(at(text, '30.033314683701462', '-90.04687552277309')).toMatchObject(nowhere)
  })

  test('an address someone typed still counts, but not the district', () => {
    expect(at('6012 BULLARD AVE')).toMatchObject({ place: '6000 block of Bullard Ave', lat: 30.045, district: null })
  })

  test('a visitor standing there can still use Near me', () => {
    expect(cityPoint({ latitude: '30.03371', longitude: '-90.04691' })).toEqual([-90.04691, 30.03371])
  })

  test('a real point close by still works', () => {
    expect(at('2012 PAT EXAMPLE', '30.0343')).toMatchObject({ place: '2000 block of Example Dr', district: 'D' })
  })
})

test('reports come out in number order, so the totals and the site settle ties alike', () => {
  const ids = clean(['2026-1000003', '2026-1000001', '2026-1000002'].map((service_request) => row({ service_request })), known, '2027-01-31').map(({ id }) => id)
  expect(ids).toEqual(['2026-1000001', '2026-1000002', '2026-1000003'])
})

// One degree north is 111,320 meters and one degree east is 96,300. N Carrollton runs north, and every other street is
// placed from it in meters.
describe('the city\'s map point places what the text cannot', () => {
  const at = (east: number, north: number): [number, number] => [-90.1 + east / 96_300, 29.98 + north / 111_320]
  const street = (fullnameabv: string, from: number, ...line: [number, number][]) =>
    ({ fullnameabv, fromleft: String(from || ''), toleft: '', fromright: '', toright: '', the_geom: { coordinates: [line.map(([x, y]) => at(x, y))] } })
  const map = readStreets([
    street('N Carrollton Ave', 1000, [0, 0], [0, 200]),
    street('N Carrollton Ave', 1100, [0, 200], [0, 400]),
    street('Moss St', 2500, [-200, 200], [200, 200]),
    street('La Salle St', 2900, [1000, 0], [1000, 200]),
    street('Allen Toussaint Blvd', 100, [2000, 0], [2000, 200]),
    street('Zephyr Ct', 200, [2300, 0], [2300, 200]),
    street('Fats Domino Ave', 1500, [2500, 0], [2500, 200]),
    street('Zimpel St', 7100, [3000, 0], [3000, 200]),
    street('Interstate 10 Service Rd N', 0, [4000, 0], [4000, 200]),
    street('Interstate 10', 0, [4030, 0], [4030, 200]),
    street('Gannon Rd', 7000, [3900, 100], [4100, 100]),
    street('Interstate 610', 0, [5000, 0], [5000, 200]),
    street('Franklin Ave', 0, [4900, 100], [5100, 100]),
    street('Paris Ave', 4000, [4940, 60], [5060, 60]),
    street('Ridge Rd', 6000, [6000, 0], [6000, 200]),
    street('Valley Rd', 6100, [6040, 0], [6040, 200]),
    street('S Ridge Rd', 6000, [6000, 200], [6000, 400]),
    street('The Lane', 100, [8000, 0], [8000, 200]),
    street('E Way', 1100, [9000, 0], [9000, 200]),
    street('Poplar St', 1100, [9015, 0], [9015, 200]),
    street('S Norman C Francis Pkwy', 300, [10000, 0], [10000, 200]),
    street('Bienville St', 3900, [10020, 100], [10200, 100]),
    street('Airline Hwy', 0, [11000, 0], [11000, 200]),
    street('Palmetto St', 0, [11045, 0], [11045, 200]),
  ])
  const placed = (final_address: string, east: number, north: number) => {
    const [longitude, latitude] = at(east, north)
    const { place, lat, lon } = clean([row({ final_address, latitude: String(latitude), longitude: String(longitude) })], map, '2027-01-31')[0]!
    return { place, pin: lat === null ? null : [Math.round((lon! + 90.1) * 96_300), Math.round((lat - 29.98) * 111_320)] }
  }
  const pinned = (text: string, [east, north]: [number, number], place: string | null, pin: [number, number] | null) => {
    const got = placed(text, east, north)
    expect(got.place).toBe(place)
    if (!pin) expect(got.pin).toBeNull()
    else for (const [i, meters] of pin.entries()) expect(Math.abs(got.pin![i]! - meters)).toBeLessThanOrEqual(2)
  }
  const corner = 'Moss St at N Carrollton Ave'

  test.each(['MOSS ST & N CARROLLTON AVE & CITY PARK AVE', 'moss and Carrolton. Never finished. Pat Example', 'Pat Example', ''])(
    'a corner is pinned at the crossing, never at the city\'s own point: %s', (text) => pinned(text, [10, 212], corner, [0, 200]))

  test.each([
    ['PAT EXAMPLE 1012 N CARROLLTON AVE', 20, 180, corner, [0, 200]],
    ['1012, N CARROLLTON AVE', 20, 180, '1000 block of N Carrollton Ave', [0, 100]],
    ['1012A N CARROLLTON AVE', 20, 180, '1000 block of N Carrollton Ave', [0, 100]],
    ['1012-14 N CARROLLTON AVE', 20, 180, '1000 block of N Carrollton Ave', [0, 100]],
    ['1012 N CARROLLTON AVENUE, NEW ORLEANS, LOUISIANA 70119', 20, 199, '1000 block of N Carrollton Ave', [0, 100]],
  ] as const)('a house is never its own pin: %s', (text, east, north, place, pin) => pinned(text, [east, north], place, [...pin]))

  test('the house number in the text picks the block, and a block the file lacks gets the closest stretch', () => {
    pinned('1112 N CARROLLTON AVENUE', [5, 150], '1100 block of N Carrollton Ave', [0, 300])
    pinned('1612 N CARROLLTON AVENUE', [5, 150], '1600 block of N Carrollton Ave', [0, 100])
    pinned('1112 PAT EXAMPLE', [5, 50], '1100 block of N Carrollton Ave', [0, 300])
    pinned('1612 PAT EXAMPLE', [5, 50], '1000 block of N Carrollton Ave', [0, 100])
    pinned('1112 CARROLLTON', [2, 1], '1100 block of N Carrollton Ave', [0, 300])
    pinned('1112 CARROLLTON', [2, -20], '1100 block of N Carrollton Ave', [0, 100])
  })

  test.each([
    ['129 ROBERT E LEE BLVD, NEW ORLEANS, LA', 2005, '100 block of Allen Toussaint Blvd'],
    ['129 E ROBERT E LEE BLVD', 2005, '100 block of Allen Toussaint Blvd'],
    ['298 WEST ROBERT E LEE BLVD, NEW ORLEANS, LA', 2305, '200 block of Zephyr Ct'],
    ['298 W ROBERT E LEE BLVD', 2005, '200 block of Zephyr Ct'],
    ['398 S JEFFERSON DAVIS PKWY.', 10014, '300 block of S Norman C Francis Pkwy'],
    ['1514 CAFFIN AVE', 2505, '1500 block of Fats Domino Ave'],
    ['7112 ZIMPLE ST', 3005, '7100 block of Zimpel St'],
    ['7112 ZIPMEL', 3005, '7100 block of Zimpel St'],
    ['2998 LASALLE ST', 1005, '2900 block of La Salle St'],
  ])('renamed streets, swapped letters and joined words: %s', (text, east, place) => expect(placed(text, east, 100).place).toBe(place))

  test('freeways', () => {
    pinned('I 10 W SERVICE RD & GANNON RD', [4005, 105], 'Gannon Rd at Interstate 10 Service Rd N', [4000, 100])
    // Paris Ave is closer to the point, but the text names the other two.
    pinned('FRANKLIN AVE & I-610 W RAMP', [5004, 62], 'Franklin Ave at Interstate 610', [5000, 100])
  })

  test('a wide avenue still meets its cross street, and a corner the text names stands even if the streets never touch', () => {
    pinned('', [10010, 100], 'Bienville St at S Norman C Francis Pkwy', [10000, 100])
    pinned('AIRLINE HWY & PALMETTO ST OVERPASS', [11002, 100], 'Airline Hwy at Palmetto St', [11000, 100])
  })

  test('a corner with only one real street in its text shows that street', () => {
    pinned('RAMP AT AIRLINE HWY & PALMETTO ST', [10930, 100], 'Palmetto St', null)
    pinned('PALMETTO ST', [20000, 100], 'Palmetto St', null)
  })

  test('a long street is found from its far end', () => {
    expect(placed('312 PAT EXAMPLE', 10001, 230).place).toBe('300 block of S Norman C Francis Pkwy')
  })

  test('text that plainly names a street far from the point is not placed', () => {
    pinned('7112 ZIMPEL ST REAR', [2, 50], null, null)
    pinned('1012 ZIMPEL', [2, 50], '1000 block of N Carrollton Ave', [0, 100])
  })

  test.each([
    ['two wrong letters', '1012 CARRXXLTON', 10, 190, null],
    ['only words that many streets share', '112 LANE ST', 8000, 210, '100 block of The Lane'],
    ['a name made only of shared words', '1112 WAY', 9010, 50, null],
    ['one wrong letter in a short word', '2512 MOSX', 10, 190, null],
    ['one word of a two-word name', '1012 TOUSSAINT', 2060, 100, '100 block of Allen Toussaint Blvd'],
    ['one word of a two-word name, too far', '1012 TOUSSAINT', 2062, 100, null],
  ])('a street is named only by all its words, one letter off at most: %s', (_, text, east, north, place) => {
    expect(placed(text, east, north).place).toBe(place)
  })

  test('limits: 60 meters, or 150 when the text names the street', () => {
    expect(placed('1012 PAT EXAMPLE', 59, 50).place).toBe('1000 block of N Carrollton Ave')
    expect(placed('1012 PAT EXAMPLE', 61, 50).place).toBeNull()
    expect(placed('1012 CARROLLTON', 149, 50).place).toBe('1000 block of N Carrollton Ave')
    expect(placed('1012 CARROLLTON', 151, 50).place).toBeNull()
  })

  test('limits: a corner with no street in the text is within 25 meters of both', () => {
    expect(placed('', 24, 224).place).toBe(corner)
    expect(placed('', 24, 226).place).not.toBe(corner)
  })

  test('limits: with no street in the text, one must be more than twice as close', () => {
    expect(placed('1012 PAT EXAMPLE', 10, 179).place).toBe('1000 block of N Carrollton Ave')
    expect(placed('1012 PAT EXAMPLE', 10, 181).place).toBeNull()
    expect(placed('1012 PAT EXAMPLE', 0, 200).place).toBeNull()
  })

  test('streets that never meet, or two halves of one street, are not a corner', () => {
    expect(placed('', 6019, 100).place).toBeNull()
    expect(String(placed('', 6000, 200).place)).not.toContain(' at ')
  })
})

test('a block the owner looked up replaces the city\'s text, and is never a house', () => {
  const answers: Record<string, string> = JSON.parse(readFileSync('data/places.json', 'utf8'))
  for (const [id, block] of Object.entries(answers)) expect([id, block]).toEqual([expect.stringMatching(/^20\d\d-\d+$/), expect.stringMatching(/^((0|\d+00) [A-Z ]+|([A-Z ]+ & )?[A-Z ]+)$/)])
  const map = readStreets([{ fullnameabv: 'Sullen Pl' }])
  const report = clean([row({ service_request: '2023-1014316', final_address: 'NEW ORLEANS LA', latitude: '0' })], map, '2027-01-31')[0]!
  expect(report.place).toBe('3100 block of Sullen Pl')
})

test('accents do not matter, and a corner looked up by hand never shows the city\'s own point', () => {
  const line = (fullnameabv: string, a: [number, number], b: [number, number]) => ({ fullnameabv, fromleft: '5000', toleft: '', fromright: '', toright: '', the_geom: { coordinates: [[a, b]] } })
  const map = readStreets([line('De Boré Cir', [-90, 30], [-90, 30.001]), line('Lincoln Beach Blvd', [-90.01, 30], [-89.99, 30]), line('Press Dr', [-90, 29.999], [-90, 30.001])])
  const at = (over: object) => clean([row({ latitude: '30.0002', longitude: '-90.0002', ...over })], map, '2027-01-31')[0]!
  expect(at({ final_address: '5012 DE BORE CIR' }).place).toBe('5000 block of De Boré Cir')
  expect(at({ final_address: 'HAYNE BLVD & PRESS DR' }).lat).toBe(30.0002)
  expect(at({ service_request: '2024-1077876', final_address: 'PAT EXAMPLE' })).toMatchObject({ place: 'Lincoln Beach Blvd at Press Dr', lat: 30, lon: -90 })
})

describe('statuses', () => {
  test.each([
    ['Pending', 'Pending', 'open', 'Pending'],
    ['Pending', 'Inspected', 'open', 'Inspected'],
    ['Pending', undefined, 'open', 'Pending'],
    ['Closed', 'Reopen', 'open', 'Reopen'],
    ['Closed', 'Resolved', 'city_fixed', 'Resolved'],
    ['Closed', 'Referred to External Agency', 'sent_elsewhere', 'Referred to External Agency'],
    ['Closed', 'Referred to Property Owner', 'sent_elsewhere', 'Referred to Property Owner'],
    ['Closed', 'Referred to Risk Management', 'sent_elsewhere', 'Referred to Risk Management'],
    ['Closed', 'Wrong Agency', 'sent_elsewhere', 'Wrong Agency'],
    ['Closed', 'Duplicate Request', 'duplicate', 'Duplicate Request'],
    ['Closed', 'Duplicate Case', 'duplicate', 'Duplicate Case'],
    ['Closed', 'Captured by Project', 'closed_other', 'Captured by Project'],
    ['Closed', 'Pending', 'closed_other', 'Pending'],
    ['Closed', undefined, 'closed_other', 'Closed'],
    ['Closed', 'Ask Pat Example', 'closed_other', 'Closed'],
  ])('D3 and D4: %s with label %s is %s', (request_status, status, expected, detail) => {
    expect(one({ request_status, status })).toMatchObject({ status: expected, detail })
  })
})

describe('dates', () => {
  test('D8: 11:30 pm on December 31 stays in 2026', () => {
    expect(one({ date_created: '2026-12-31T23:30:00.000' }).created).toBe('2026-12-31')
  })

  test('closed earlier the same day counts as that day, and an open report has no closing date', () => {
    const closed = { request_status: 'Closed', status: 'Resolved', date_created: '2026-12-02T09:00:00.000' }
    expect(one({ ...closed, case_close_date: '2026-12-01T00:00:00.000' }).closed).toBe('2026-12-02')
    expect(one({ case_close_date: '2026-12-05T00:00:00.000' }).closed).toBeNull()
  })
})

test('the last update shows only on an open report, and only when the date makes sense', () => {
  expect(one({ date_modified: '2026-12-05T10:00:00.000' }).updated).toBe('2026-12-05')
  for (const date_modified of [undefined, 'soon', '2026-11-30T10:00:00.000', '2099-01-01T10:00:00.000'])
    expect(one({ date_modified })).not.toHaveProperty('updated')
  expect(one({ request_status: 'Closed', status: 'Resolved', case_close_date: '2026-12-09T00:00:00.000', date_modified: '2026-12-10T10:00:00.000' })).not.toHaveProperty('updated')
})

test('names who has a report only when the city says so', () => {
  const sent = { request_status: 'Closed', status: 'Referred to External Agency', responsible_agency: 'Department of Public Works' }
  const agency = (over: object) => clean([row(over)], known, '2027-01-31', new Set(['1000001']))[0]!.agency
  expect(agency({ responsible_agency: 'Department of Public Works' })).toBe('Public Works')
  // A made-up name stands for anything else the city might type there.
  for (const responsible_agency of [undefined, 'Pat Example']) expect(agency({ responsible_agency })).toBeUndefined()
  // 311 still names Public Works on a report it sent on, so that is never repeated.
  expect(agency(sent)).toBe('Sewerage & Water Board')
  expect(agency({ ...sent, service_request: '2026-1000002' })).toBeUndefined()
  expect(agency({ ...sent, request_status: 'Pending' })).toBe('Public Works')
  for (const status of ['Resolved', 'Referred to Property Owner']) expect(agency({ ...sent, status })).toBeUndefined()
})

test("report numbers in Public Works' list are read with or without the year, and nothing else is", () => {
  const list = ['1342799', '2026-1000001', ' 900002 ', '', null, 'Pat Example 504-555-0100'].map((RequestID_311) => ({ attributes: { RequestID_311 } }))
  expect([...reportNumbers([...list, {}])]).toEqual(['1342799', '1000001', '900002'])
})

test('leaves out a report dated in the future, so one typo cannot move every total', () => {
  const rows = [row(), row({ date_created: '2062-12-01T00:00:00' }), row({ request_status: 'Closed', case_close_date: '2062-12-01T00:00:00' })]
  expect(clean(rows, known, '2026-12-25')).toHaveLength(1)
})

test('only the documented fields come out', () => {
  const report = one({ contractor: 'Pat Example' } as object)
  expect(Object.keys(report).join()).toBe('id,district,place,kind,lat,lon,status,detail,created,closed')
  expect(one({ address_councildis: 'Pat Example' }).district).toBeNull()
})

test.each([
  ['D5: not a pothole', { request_reason: 'Street Light' }],
  ['no request number', { service_request: undefined }],
  ['a name where the number goes', { service_request: 'Pat Example' }],
  ['no open or closed state', { request_status: undefined }],
  ['no creation date', { date_created: undefined }],
])('stops on a bad row, without quoting it: %s', (_, over) => {
  expect(() => one(over)).toThrow(/^1 of 1 rows/)
})
