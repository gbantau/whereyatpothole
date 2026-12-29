// The beta's translations have to keep up with en.json: a missing line would show as "undefined".
import { expect, test } from 'vitest'
import en from '../src/strings/en.json'
import es from '../beta/es.json'
import vi from '../beta/vi.json'

/** Every string by its place in the file, with the values it fills in and the addresses it links to. */
const shape = (value: unknown, at = ''): string[] =>
  typeof value === 'string'
    ? [`${at} ${(value.match(/\{\w+\}|\]\([^)]*\)/g) ?? []).sort().join()}`]
    : Object.entries(value as object).flatMap(([key, inner]) => shape(inner, `${at}.${key}`))

test.each([['Spanish', es], ['Vietnamese', vi]])('%s has every line, value and link that English has', (_, words) => {
  expect(shape(words).sort()).toEqual(shape(en).sort())
})
