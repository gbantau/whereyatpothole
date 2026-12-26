// Pothole history, and the owner's words. All of it is in docs/content.md.
import { el, icon, link, out, photo, words } from '../dom.ts'
import type { Page } from '../main.ts'

const POST = 'https://www.instagram.com/reel/DhOyNBQgNbw'
const MACHINES = 'https://www.fox8live.com/2026/12/22/moreno-unveils-new-equipment-block-by-block-new-orleans-street-repairs/'
const PHOTOS = words.why.photos as [name: string, alt: string, caption: string, page: string, license: string, note: string][]

/** A photo with its credit and license. */
function credited(index: number) {
  const [name, alt, text, page, version, note] = PHOTOS[index]!
  return el('figure', {},
    photo(name, alt),
    el('figcaption', {},
      el('strong', {}, text),
      el('span', { class: 'sm' }, words.why.photo, out(page, words.why.by), ', ',
        out(`https://creativecommons.org/licenses/by/${version}/`, `CC BY ${version}`), note),
    ),
  )
}

/** A question that opens to its answer. */
export const fold = (title: string, ...answer: (Node | false)[]) => el('details', {}, el('summary', {}, title), ...answer)

const paragraph = (text: string) => el('p', {}, text)

export const why: Page = {
  title: words.nav.why,
  top: [
    el('section', { class: 'in' },
      el('h1', {}, words.why.headline),
      el('div', { class: 'photos' }, ...PHOTOS.map((_, i) => credited(i)),
        el('div', { class: 'card purple' }, el('h2', {}, words.why.party[0]!), paragraph(words.why.party[1]!))),
    ),
    el('section', { class: 'in' },
      el('h2', {}, words.why.many),
      el('div', { class: 'three' }, ...words.why.causes.map(([drawing, title, text]) =>
        el('div', { class: 'row' }, icon(drawing!, 96), el('div', {}, el('h3', {}, title!), el('p', { class: 'sm' }, text!))))),
    ),
    el('section', { class: 'in two' },
      el('div', { class: 'stack' }, el('h2', {}, words.why.title), ...words.why.text.map(paragraph), link('/scoreboard', words.why.going, 'btn')),
      el('div', { class: 'stack' },
        el('div', { class: 'card navy' }, el('h2', {}, words.why.post[0]!), paragraph(words.why.post[1]!), out(POST, words.why.watch, 'btn lt')),
        el('div', { class: 'card gold' }, el('h2', {}, words.why.machines),
          el('div', { class: 'pair' }, ...words.why.steps.map(([drawing, title, text]) =>
            el('div', { class: 'stack' }, icon(drawing!, 230), el('strong', {}, title!), el('span', { class: 'sm' }, text!)))),
          el('p', {}, words.why.blocks, out(MACHINES, words.why.newsDate)))),
    ),
    el('section', { class: 'in folds' },
      el('h2', {}, words.why.howTitle),
      ...words.why.how.map(([question, answer]) => fold(question!, paragraph(answer!))),
      fold(words.why.mistake[0]!, el('p', {}, words.why.mistake[1]!, link(`mailto:${words.why.email}`, words.why.email), words.why.mistake[2]!)),
      el('p', { class: 'sm' }, words.why.community),
    ),
  ],
  body: () => [],
}
