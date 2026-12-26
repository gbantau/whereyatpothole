// Search runs here, on the visitor's device. Nothing typed is sent anywhere.
import type { Spot } from './data.ts'

const TYPES = /\s(st|street|ave|avenue|blvd|boulevard|rd|road|dr|drive|ct|court|pl|place|ln|lane|hwy|highway|pkwy|parkway)$/
const DIRECTIONS = /\b(north|south|east|west)\b/g
const BLOCK = /^(First|\d+) block of /

/** What people type, and how the city's street file spells it. */
const ALIASES: [RegExp, string][] = [
  [/ new orleans\b.*/, ''],
  [/\b1st\b/, 'first'], [/\b2nd\b/, 'second'], [/\b3rd\b/, 'third'], [/\b4th\b/, 'fourth'], [/\b5th\b/, 'fifth'],
  [/\b6th\b/, 'sixth'], [/\b7th\b/, 'seventh'], [/\b8th\b/, 'eighth'],
  [/\bmlk\b/, 'martin luther king'], [/\bdr (?=martin)/, ''],
  [/\bgen\b/, 'general'], [/\bdegaulle\b/, 'de gaulle'],
  // Renamed streets.
  [/\bw(est)? robert e lee( blvd| boulevard)?\b/, 'zephyr ct'], [/\b(e(ast)? )?robert e lee\b/, 'allen toussaint'], [/\bjeff(erson)? davis\b/, 'norman c francis'], [/\bcaffin\b/, 'fats domino'], [/\bhaynes?\b/, 'lincoln beach'],
]

/** Ignores case, punctuation, street type and spelled-out directions. */
export const normalize = (text: string) =>
  ALIASES.reduce((name, [typed, spelled]) => name.replace(typed, spelled), text.normalize('NFD').toLowerCase().replace(/[.,'\u0300-\u036f]/g, ''))
    .replace(/\bsaint\b/g, 'st')
    .replace(DIRECTIONS, (word) => word[0]!)
    .replace(/\s+/g, ' ')
    .trim()
    .replace(TYPES, '')

const streetsOf = (place: string) => place.replace(BLOCK, '').split(' at ')
const blockOf = (place: string) => Number(BLOCK.exec(place)?.[1]?.replace('First', '0') ?? NaN)

export function search(typed: string, spots: Spot[]) {
  const query = typed.replace(/^\s*first block( of)?\s+/i, '0 ')
  const house = /^\s*(\d+)\s+(?:(?:block|blk)\s+(?:of\s+)?)?/i.exec(query)
  const words = query
    .slice(house?.[0].length ?? 0)
    .split(/&|\/|\bat\b|\band\b/i)
    .map(normalize)
    .filter(Boolean)
  if (!words.length) return []
  const found = spots.filter(({ place }) => {
    if (!place) return false
    const streets = streetsOf(place).map((street) => ` ${normalize(street)}`)
    return words.every((word) => streets.some((street) => street.includes(` ${word}`)))
  })
  // With a house number, show that block if we have it, or else the whole street.
  const hundred = Math.floor(Number(house?.[1]) / 100) * 100
  const block = found.filter(({ place }) => blockOf(place!) === hundred)
  return block.length ? block : found
}

/** How many letters are wrong, missing or added. Two swapped count as one. */
export function distance(a: string, b: string) {
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)]
  for (let i = 1; i <= a.length; i++) {
    const [row, last, before] = [[i], rows[i - 1]!, rows[i - 2]]
    for (let j = 1; j <= b.length; j++) {
      const swapped = before && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]
      row[j] = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + Number(a[i - 1] !== b[j - 1]), swapped ? before[j - 2]! + 1 : Infinity)
    }
    rows.push(row)
  }
  return rows[a.length]![b.length]!
}

/** Street names within two letters of what was typed. */
export function suggest(query: string, spots: Spot[]) {
  const word = normalize(query.replace(/^\s*\d+\s+/, ''))
  const streets = new Set(spots.flatMap(({ place }) => (place ? streetsOf(place) : [])))
  return [...streets]
    .map((street) => {
      const name = normalize(street)
      return { street, off: Math.min(...[name, ...name.split(' ')].map((part) => distance(word, part))) }
    })
    .filter(({ off }) => off <= 2 && off < word.length / 2)
    .sort((a, b) => a.off - b.off || a.street.localeCompare(b.street))
    .slice(0, 3)
    .map(({ street }) => street)
}
