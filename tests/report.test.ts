// Made-up reports: what we may say about a report the city combined with another.
import { expect, test } from 'vitest'
import { toSpots, type Report } from '../src/data.ts'
import { combined } from '../src/pages/spot.ts'

const report = (id: string, status: Report['status'], created: string, closed: string | null = null): Report => ({
  id, status, created, closed, district: 'B', place: '100 block of Example St', kind: 'block', lat: null, lon: null, detail: 'Pending',
})
const spotOf = (...reports: Report[]) => toSpots(reports, '2026-12-23')[0]!
const dup = report('2026-0000002', 'duplicate', '2026-11-20', '2026-11-21')

test('a fix from before a report was filed is never called a fix of it', () => {
  const old = report('2025-0000001', 'city_fixed', '2024-12-01', '2025-01-07')
  expect(combined(spotOf(old, dup), dup)).toContain("wasn't marked Resolved")
  // Nor does the spot's box or dot claim it.
  expect([spotOf(old, dup).lead.status, spotOf(old, dup).kind]).toEqual(['duplicate', 'other'])
})

test('the newest closing speaks for a place, even when a later report closed sooner', () => {
  const fixed = report('2026-0000003', 'city_fixed', '2026-01-05', '2026-12-01')
  const sent = report('2026-0000004', 'sent_elsewhere', '2026-11-01', '2026-11-05')
  expect(spotOf(fixed, sent).kind).toBe('fix')
  // And the answer about a combined report never disagrees with the box below it.
  const later = report('2026-0000005', 'sent_elsewhere', '2026-11-01', '2026-12-10')
  expect(spotOf(fixed, later, dup).kind).toBe('sent')
  expect(combined(spotOf(fixed, later, dup), dup)).toContain("wasn't marked Resolved")
})

test('a fix after it was filed is reported, and an open report comes first', () => {
  const fixed = report('2026-0000003', 'city_fixed', '2026-11-01', '2026-12-01')
  expect(combined(spotOf(fixed, dup), dup)).toMatch(/^Another report at that spot was resolved December 1/)
  expect(spotOf(fixed, dup).kind).toBe('fix')
  expect(combined(spotOf(fixed, dup, report('2026-0000004', 'open', '2026-12-13')), dup)).toContain('still has an open report')
})
