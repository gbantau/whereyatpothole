// Made-up reports: which one speaks for a place.
import { expect, test } from 'vitest'
import { toSpots, type Report } from '../src/data.ts'

const report = (id: string, status: Report['status'], created: string, closed: string | null = null): Report => ({
  id, status, created, closed, district: 'B', place: '100 block of Example St', kind: 'block', lat: null, lon: null, detail: 'Pending',
})
const spotOf = (...reports: Report[]) => toSpots(reports, '2026-12-23')[0]!
const dup = report('2026-0000002', 'duplicate', '2026-11-20', '2026-11-21')

test('a place reported again after a fix is not shown as resolved', () => {
  const old = report('2025-0000001', 'city_fixed', '2024-12-01', '2025-01-07')
  expect([spotOf(old, dup).lead.status, spotOf(old, dup).kind]).toEqual(['duplicate', 'other'])
})

test('the newest closing speaks for a place, even when a later report closed sooner', () => {
  const fixed = report('2026-0000003', 'city_fixed', '2026-01-05', '2026-12-01')
  const sent = report('2026-0000004', 'sent_elsewhere', '2026-11-01', '2026-11-05')
  expect(spotOf(fixed, sent).kind).toBe('fix')
  const later = report('2026-0000005', 'sent_elsewhere', '2026-11-01', '2026-12-10')
  expect(spotOf(fixed, later, dup).kind).toBe('sent')
})

test('a fix after a duplicate was filed speaks for the place, and an open report comes first', () => {
  const fixed = report('2026-0000003', 'city_fixed', '2026-11-01', '2026-12-01')
  expect(spotOf(fixed, dup).kind).toBe('fix')
  expect(spotOf(fixed, dup, report('2026-0000004', 'open', '2026-12-13')).lead.status).toBe('open')
})
