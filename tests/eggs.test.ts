import { expect, test } from 'vitest'
import type { Spot } from '../src/data.ts'
import { MARDI_GRAS, babySpot, mardiGrasSince, thisWeek } from '../src/eggs.ts'

/** Fat Tuesday is 47 days before Easter. This is the usual way to work out Easter. */
function fatTuesday(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1 - 47)).toISOString().slice(0, 10)
}

test('every Mardi Gras in the list is the real one, with no year skipped', () => {
  expect(MARDI_GRAS).toEqual(MARDI_GRAS.map((_, i) => fatTuesday(2019 + i)))
})

test('counts the Mardi Gras a report has seen, not one that falls on the day it was made', () => {
  expect(mardiGrasSince('2024-12-28', '2026-12-26')).toBe(2)
  expect(mardiGrasSince('2026-02-17', '2026-12-26')).toBe(0)
  expect(mardiGrasSince('2026-02-16', '2026-02-17')).toBe(1)
})

const spot = (key: string, open: number, detail = 'Pending', closed: string | null = null, point: [number, number] | null = [-90, 30]) =>
  ({ key, open: Array(open).fill({}), lead: { detail, closed }, point }) as unknown as Spot

test('the baby hides in one waiting dot, from January 6 to Mardi Gras, and moves each day', () => {
  const spots = [spot('a', 1), spot('b', 1), spot('c', 0), spot('d', 1, 'Pending', null, null), spot('e', 1)]
  for (const day of ['2027-01-05', '2027-02-10', '2026-12-25']) expect(babySpot(spots, day)).toBeUndefined()
  const hid = ['2027-01-06', '2027-01-07', '2027-02-09'].map((day) => babySpot(spots, day))
  for (const key of hid) expect(['a', 'b', 'e']).toContain(key)
  expect(hid[0]).not.toBe(hid[1])
  expect(babySpot([...spots].reverse(), '2027-01-06')).toBe(hid[0])
})

test('the second line is for places Resolved in the last 7 days of data, in the city\'s own word', () => {
  const spots = [
    spot('today', 0, 'Resolved', '2026-12-26'), spot('week', 0, 'Resolved', '2026-12-20'), spot('old', 0, 'Resolved', '2026-12-19'),
    spot('open', 1, 'Resolved', '2026-12-26'), spot('other', 0, 'Duplicate Request', '2026-12-26'), spot('nowhere', 0, 'Resolved', '2026-12-26', null), spot('later', 0, 'Resolved', '2026-12-27'),
  ]
  expect(thisWeek(spots, '2026-12-26').map(({ key }) => key)).toEqual(['today', 'week', 'nowhere'])
})
