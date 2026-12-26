import { expect, test } from 'vitest'
import { look } from '../scripts/owner/look.ts'
import { row, streets } from './city.ts'

const columns = [{ fieldName: 'status', name: 'Status' }, { fieldName: 'rowid', name: 'RowID' }]
const page = (...rows: Parameters<typeof look>[0]) => look(rows, columns, streets, '2026-12-25', '2026-03-30')

test('says where each report shows, and why the others do not', () => {
  const old = { request_status: 'Closed', status: 'Resolved', date_created: '2022-02-01T09:00:00.000', case_close_date: '2022-03-01T09:00:00.000' }
  const { rows } = page(
    row(),
    row({ service_request: '2026-1000002', final_address: 'PAT EXAMPLE', latitude: '0', longitude: '0' }),
    row({ service_request: '2026-1000003', final_address: 'BULLARD AVE', latitude: '0', longitude: '0' }),
    row({ service_request: '2022-1000004', ...old }),
    row({ service_request: '2026-1000005', date_created: '2027-02-01T09:00:00.000' }),
    row({ service_request: '2026-1000006', request_reason: 'Tree Trim' }),
    row({ service_request: '2024-1000007', ...old, date_created: '2024-02-01T09:00:00.000', case_close_date: '2025-03-01T09:00:00.000', final_address: '6012 CURRAN RD' }),
  )
  expect(rows.map(({ where }) => where.split(':')[0])).toEqual([
    'Home map', '"Not on the map" list', 'Home list, no pin', 'Its own page', 'Left out', 'Stops the daily update', 'Search and its own page',
  ])
  expect(rows.slice(0, 3).map(({ placed }) => placed)).toEqual(['Address text', 'Not placed', 'Street name only'])
  expect(rows[1]!.check).toEqual(['No place found', 'City gave no usable map point'])
})

test('tells a place found from the map point from one in the text', () => {
  expect(page(row({ final_address: '6012 BULARD AVE', latitude: '30.0438', longitude: '-89.96' })).rows[0]).toMatchObject({
    placed: "City's map point", report: { place: '6000 block of Bullard Ave' },
  })
})

test('counts what each column holds, used or not', () => {
  expect(page(row(), row({ status: undefined })).columns).toMatchObject([
    { fieldName: 'status', filled: 1, top: [['Pending', 1]] },
    { fieldName: 'rowid', filled: 0, use: null },
  ])
})

test('lists the busiest places, and what changed after it was closed', () => {
  const closed = { request_status: 'Closed', status: 'Resolved', case_close_date: '2026-12-05T09:00:00.000' }
  const { busiest, rows } = page(
    row({ final_address: '6012 CURRAN RD' }),
    { ...row({ service_request: '2026-1000002', ...closed }), date_modified: '2026-12-09T09:00:00.000' },
    { ...row({ service_request: '2026-1000003', ...closed }), date_modified: '2026-12-05T14:00:00.000' },
    { ...row({ service_request: '2026-1000004', final_address: '6014 BULLARD AVE' }), date_modified: '2026-12-01T10:00:00.000' },
    row({ service_request: '2024-1000006', ...closed, date_created: '2024-02-01T09:00:00.000', case_close_date: '2024-03-01T09:00:00.000', status: 'Duplicate Request', address_councildis: 'A' }),
    row({ service_request: '2021-1000005', date_created: '2021-12-31T09:00:00.000' }),
  )
  expect(busiest.map(({ place, district, total, open, fixed }) => [place, district, total, open, fixed])).toEqual([
    ['6000 block of Bullard Ave', 'E, A', 4, 1, 2], ['6000 block of Curran Rd', 'E', 1, 1, 0],
  ])
  expect(rows.slice(1, 4).map(({ check }) => check)).toEqual([
    ['Changed a day or more after closing'], [], [],
  ])
})

test('asks about an open report the city never touched only after 30 days', () => {
  const made = (day: string) => ({ ...row({ date_created: `${day}T09:00:00.000` }), date_modified: `${day}T10:00:00.000` })
  expect(page(made('2026-11-20'), made('2026-12-01'), { ...made('2026-11-20'), date_modified: '2026-11-21T08:00:00.000' }).rows.map(({ check }) => check)).toEqual([['Open over 30 days, and not changed after its first day'], [], []])
})

test('an open report from before 2023 is in search, not on the home page', () => {
  expect(page(row({ date_created: '2022-12-30T09:00:00.000' })).rows[0]!.where).toBe('Search and its own page')
})

test('finds an open report with a newer Resolved one at its address, but not with an older one, or one that only shares a block', () => {
  const { rows } = page(
    row(),
    row({ service_request: '2026-1000002', final_address: '6014 BULLARD AVE' }),
    row({ service_request: '2026-1000003', request_status: 'Closed', status: 'Resolved', date_created: '2026-12-02T09:00:00.000', case_close_date: '2026-12-05T09:00:00.000' }),
  )
  const older = row({ service_request: '2026-1000004', request_status: 'Closed', status: 'Resolved', date_created: '2026-11-02T09:00:00.000', case_close_date: '2026-12-05T09:00:00.000' })
  expect(page(row(), older).rows[0]!.check).toEqual([])
  expect(rows.map(({ check }) => check)).toEqual([['Open, but a newer report at the same address is Resolved'], [], []])
})
