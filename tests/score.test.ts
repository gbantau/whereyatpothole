// Counts here are made up. The real ones are in data/city-counts.json, and only the last test reads it.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { score, type Counts } from '../src/score.ts'

const total = { from: '2026-01-01', through: '2026-09-10', filled: 19092, filledBeforeGoalApprox: 5000, published: '2026-09-10', source: '' }
const base: Counts = { weeklyGoals: [{ potholes: 1500, from: '2026-03-30' }], potholesFilled: [total] }
const week = (through: string, filled: number) => {
  const from = new Date(Date.parse(through) - 6 * 86_400_000).toISOString().slice(0, 10)
  return { from, through, filled, published: through, source: '' }
}
const withCounts = (...more: Counts['potholesFilled']) => ({ ...base, potholesFilled: [total, ...more] })
const say = (...filled: number[]) => {
  const weeks = filled.map((n, i) => week(`2027-01-${String(10 + 7 * i).padStart(2, '0')}`, n))
  return score(withCounts(...weeks), weeks.at(-1)!.through).verdict
}

test('the average covers only what was filled after the goal began', () => {
  const { average, since, weeksCounted } = score(base, '2026-12-25')
  expect([average, since]).toEqual([600, 14092])
  expect(weeksCounted).toBeCloseTo(23.57)
})

test('S1: 675, 1,500 and 1,800 in a week are behind, met, and over', () => {
  expect(say(675)).toBe('behind')
  expect(say(1199)).toBe('behind')
  expect(say(1200)).toBe('close')
  expect(say(1500)).toBe('met')
  expect(say(1800)).toBe('beat')
  expect(say(900, 1100, 1300)).toBe('streak')
  expect(say(900, 1600, 1300)).toBe('close')
})

test('S2: a weekly count more than 14 days old gives way to the average', () => {
  const data = withCounts(week('2027-01-10', 1800))
  expect(score(data, '2027-01-24')).toMatchObject({ verdict: 'beat', noCount: false })
  expect(score(data, '2027-01-25')).toMatchObject({ verdict: undefined, week: undefined, noCount: false, average: 600 })
})

test('S3: a city zero is a zero, and no count is not', () => {
  expect(say(0)).toBe('zero')
  expect(score(base, '2027-01-05')).toMatchObject({ week: undefined, verdict: undefined })
})

test('S4: January 1 has no 2027 count, December 31 does have a 2026 one', () => {
  expect(score(base, '2027-01-01')).toMatchObject({ noCount: true, average: 600 })
  expect(score(base, '2026-12-31').noCount).toBe(false)
})

test('a newer total beats an older week, and is never added to it', () => {
  const spring = { from: '2027-01-01', through: '2027-03-31', filled: 12000, published: '2027-04-01', source: '' }
  const data = withCounts(week('2027-03-28', 900), spring)
  expect(score(data, '2027-04-02')).toMatchObject({ week: undefined, since: 12000, average: 930 })
})

test('a month on its own never stands in for the year', () => {
  const october = { from: '2026-10-01', through: '2026-10-31', filled: 2500, published: '2026-11-02', source: '' }
  expect(score(withCounts(october), '2026-12-25')).toMatchObject({ average: 600, total: { filled: 19092 } })
})

test('a week is judged by the goal in force that week', () => {
  const data = { ...withCounts(week('2027-01-17', 1600)), weeklyGoals: [...base.weeklyGoals, { potholes: 2000, from: '2027-01-18' }] }
  expect(score(data, '2027-01-19')).toMatchObject({ verdict: 'beat', goal: 1500 })
})

test('three weeks behind still counts as three across New Year', () => {
  const data = withCounts(week('2026-12-20', 700), week('2026-12-27', 700), week('2027-01-03', 700))
  expect(score(data, '2027-01-05').verdict).toBe('streak')
})

test('the real file has what the score needs', () => {
  const real = JSON.parse(readFileSync('data/city-counts.json', 'utf8')) as Counts
  for (const { from, through, filled, published, source } of real.potholesFilled) {
    expect(from < through && published >= through && Number.isInteger(filled)).toBe(true)
    expect(source).toMatch(/^https:/)
  }
  expect(score(real, '2026-12-25').goal).toBe(1500)
})
