// Building the page. Text only ever goes in as text, so city data can't become code.
import words from './strings/en.json'

export { words }

const PICTURES = import.meta.glob<string>('../design/{icons/*.svg,photos/*.webp}', { eager: true, import: 'default' })

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: (Node | string | false | null | undefined)[]
) {
  const node = document.createElement(tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  node.append(...children.filter((child) => child !== false && child != null))
  return node
}

export const number = (value: number) => value.toLocaleString('en-US')

/** Puts values into a sentence. A number gets its comma here. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => values[key]!.toLocaleString('en-US'))

/** The tab's name: the page's own words, then the site's. */
export const setTitle = (title?: string) => {
  document.title = [title, words.name].filter(Boolean).join(' · ')
}

export const icon = (name: string, size: number) =>
  el('img', { src: PICTURES[`../design/icons/${name}.svg`]!, alt: '', width: String(size) })

export const photo = (name: string, alt: string) =>
  el('img', { class: 'photo', src: PICTURES[`../design/photos/${name}.webp`]!, alt, width: '900', height: '675', loading: 'lazy' })

/** A link to another site. It opens a new tab, and says so. */
export const out = (href: string, text: string, kind = '') =>
  el('a', { href, target: '_blank', rel: 'noopener', class: kind }, text, ' ',
    el('span', { 'aria-hidden': 'true' }, '↗'), el('span', { class: 'hid' }, words.newTab))

export const link = (href: string, text: string, kind = '') => el('a', { href, class: kind }, text)

/** Letters or numbers on street tiles. A label says the same thing for screen readers. */
export const tiles = (text: string) =>
  el('span', { class: 'tiles', 'aria-hidden': 'true' }, ...[...text].map((letter) => el('span', { class: { ' ': 'gap', ',': 'comma' }[letter] ?? '' }, letter)))

/** A colored length, from 0 to 100. */
export function bar(kind: string, percent: number, side: 'width' | 'height' = 'width') {
  const node = el('i', { class: kind })
  node.style[side] = `${percent}%`
  return node
}
