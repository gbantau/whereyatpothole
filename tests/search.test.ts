import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { summarize } from '../pipeline/summarize.ts'
import { toSpots, type Reports, type Summary } from '../src/data.ts'
import { normalize, search, suggest } from '../src/search.ts'

const read = <T>(file: string) => JSON.parse(readFileSync(`tests/fixtures/${file}.json`, 'utf8')) as T
const { reports, asOf } = read<Reports>('reports')
const spots = toSpots(reports, asOf)
const found = (query: string) => search(query, spots).map(({ place }) => place)

test('the made-up totals agree with the made-up reports', () => {
  expect(read<Summary>('summary')).toEqual(summarize(reports, '2026-12-25', '2026-03-30'))
})

test('case, punctuation, street type and spelled-out directions are ignored', () => {
  expect(normalize('  NORTH Hennessey  St. ')).toBe('n hennessey')
  expect(normalize('Saint Charles Avenue')).toBe('st charles')
  for (const query of ['north hennessey street', 'N Hennessey', 'hennessey'])
    expect(found(query)).toEqual(['100 block of N Hennessey St'])
})

test('everyday spellings find the city\'s spelling', () => {
  expect(normalize('1st St')).toBe(normalize('First St'))
  expect(normalize('Dr. Martin Luther King Jr Blvd')).toBe(normalize('Martin Luther King, Jr. Blvd'))
  expect(normalize('MLK')).toBe('martin luther king')
  expect(normalize('M.L.K.')).toBe('martin luther king')
  expect(['6th', '7th', '8th'].map(normalize)).toEqual(['sixth', 'seventh', 'eighth'])
  expect(normalize('de bore')).toBe(normalize('De Boré Dr'))
  expect(normalize('Hayne Blvd')).toBe(normalize('Lincoln Beach Blvd'))
  for (const old of ['Robert E Lee', 'E Robert E Lee Blvd', 'East Robert E. Lee Blvd']) expect(normalize(old)).toBe(normalize('Allen Toussaint Blvd'))
  for (const old of ['W Robert E Lee', 'West Robert E. Lee Blvd', 'West Robert E Lee Boulevard']) expect(normalize(old)).toBe(normalize('Zephyr Ct'))
  expect(normalize('S Jeff Davis Pkwy')).toBe(normalize('S Norman C Francis Pkwy'))
  expect(normalize('Gen DeGaulle')).toBe(normalize('General De Gaulle Dr'))
  expect(normalize('Magazine St, New Orleans, LA 70115')).toBe('magazine')
  expect(normalize('New Orleans St')).toBe('new orleans')
})

test('the short way of saying an interstate finds it', () => {
  const interstates = ['Canal Blvd at Interstate 610', '8500 block of Interstate 10 Service Rd N'].map((place) => ({ ...spots[0]!, place }))
  const places = (query: string) => search(query, interstates).map(({ place }) => place)
  for (const query of ['I-10', 'I10', 'i 10', '8500 I-10 Service Rd', 'I - 10', 'interstate10', 'I-10 East', 'I10 westbound', 'I-10 E.', 'I-10 Service Rd N']) expect(places(query)).toEqual([interstates[1]!.place])
  for (const query of ['I-610', 'I610', 'i 610', 'canal and I-610']) expect(places(query)).toEqual([interstates[0]!.place])
})

test('corners match in either order, and a house number picks its block', () => {
  for (const query of ['St Charles and Louisiana', 'louisiana ave & st. charles'])
    expect(found(query)).toEqual(['Louisiana Ave at St Charles Ave'])
  expect(found('4012 Napoleon Ave')).toEqual(['4000 block of Napoleon Ave'])
  expect(found('9999 Napoleon Ave')).toHaveLength(2)
  expect(found('   ')).toEqual([])
})

test('suggestions are streets within two letters', () => {
  expect(suggest('Napolean', spots)).toEqual(['Napoleon Ave'])
  // Two swapped letters count as one mistake, so there is room for one more.
  expect(suggest('Naploean', spots)).toEqual(['Napoleon Ave'])
  expect(suggest('zzzzzz', spots)).toEqual([])
})

test('a short word only gets streets that share more than half its letters', () => {
  const streets = toSpots(['Oak St', 'Polk Ave', 'Laurel St'].map((place, i) => ({ ...reports[0]!, id: `${i}`, place })), asOf)
  expect(suggest('oka', streets)).toEqual(['Oak St'])
  expect(suggest('pokl', streets)).toEqual(['Polk Ave'])
  expect(suggest('luarl', streets)).toEqual(['Laurel St'])
  // One letter off in two, two off in three, two off in four.
  for (const word of ['ok', 'ark', 'pick']) expect(suggest(word, streets), word).toEqual([])
})

test('a spot counts from its oldest open report and keeps the point any report has', () => {
  const bullard = spots.find(({ place }) => place === '6000 block of Bullard Ave')!
  expect([bullard.days, bullard.kind, bullard.reports.length]).toEqual([52, 'mid', 2])
  expect(bullard.point).toEqual([-89.95882, 30.04441])
  // A spot with nothing but a combined report is never drawn as open.
  expect(spots.find(({ place }) => place === '7700 block of Earhart Blvd')!.kind).toBe('other')
  expect(spots.filter(({ place }) => !place)).toHaveLength(1)
})
