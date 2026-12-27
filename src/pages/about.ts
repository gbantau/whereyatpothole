// Who runs the site, how a pothole is made, and how to reach us. The words are in docs/content.md.
import { PICTURES, el, icon, link, out, words } from '../dom.ts'
import type { Page } from '../main.ts'

const said = words.about

/** A question that opens to its answer. */
export const fold = (title: Node | string, ...answer: (Node | false)[]) => el('details', {}, el('summary', {}, title), ...answer)

/** A paragraph of our own words, where [these words](https://...) are a link. */
export const text = (written: string, kind = '') => el('p', { class: kind }, ...written.split(/(\[.+?\]\(.+?\))/).map((part) => {
  const [, name, href] = part.match(/^\[(.+)\]\((.+)\)$/) ?? []
  return href ? out(href, name!) : part
}))

const titled = ([title, written]: string[]) => [el('h2', {}, title!), text(written!)]

const step = ([drawing, title, written]: string[]) =>
  el('div', { class: 'row' }, drawing! && icon(drawing, 84), el('div', {}, el('h3', {}, title!), text(written!, 'sm')))

const photo = ([name, alt, title, credit]: string[]) =>
  el('figure', {},
    el('img', { class: 'photo', src: PICTURES[`../design/photos/${name}.webp`]!, alt: alt!, width: '900', height: '675', loading: 'lazy' }),
    el('figcaption', {}, el('strong', {}, title!), text(credit!, 'sm')))

// Nothing loads from Instagram until a tap, and the sandbox keeps its player off the page. Firefox needs onfocus to show this tall button whole.
const play = el('button', { class: 'btn lt' }, el('img', { class: 'photo', src: PICTURES['../design/photos/post.webp']!, alt: said.post[2]!, width: '900', height: '595' }))
const player = el('iframe', { src: 'https://www.instagram.com/reel/DhOyNBQgNbw/embed/', title: said.post[3]!, width: '360', height: '595', allow: 'fullscreen', sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox' })
play.onclick = () => play.replaceWith(player)
play.onfocus = () => play.matches(':focus-visible') && play.scrollIntoView({ block: 'nearest' })
player.onload = () => player.focus({ preventScroll: true })

export const about: Page = {
  title: words.nav.about,
  top: [
    el('section', { class: 'in two' },
      el('div', { class: 'stack' },
        el('div', { class: 'tally' }, el('img', { src: PICTURES['../design/photos/gabriela.webp']!, alt: said.face, width: '104', height: '104' }), el('div', {}, el('h1', {}, said.title[0]!), text(said.title[1]!, 'sm'))),
        ...said.text.map((written) => text(written)), link('/scoreboard', said.going, 'btn')),
      el('div', { class: 'card navy' }, ...titled(said.post), text(said.post[4]!, 'sm'), play)),
    el('section', { class: 'in' }, el('h2', {}, said.headline),
      el('div', { class: 'photos' }, ...said.photos.map(photo), el('div', { class: 'card purple' }, ...titled(said.party)))),
    el('section', { class: 'in two' },
      el('div', { class: 'stack list' }, el('h2', {}, said.made), ...said.causes.map(step), text(said.sources, 'sm')),
      el('div', { class: 'card gold' }, el('h2', {}, said.machines), el('div', { class: 'list' }, ...said.steps.map(step)))),
    el('section', { class: 'in two' },
      el('div', { class: 'stack list' }, el('h2', {}, said.questions),
        el('div', { class: 'stack asks' }, ...said.how.map(([question, answer]) => fold(question!, text(answer!))))),
      el('div', { class: 'card' }, ...titled(said.hello), el('a', { href: `mailto:${said.hello[2]}` }, said.hello[2]!.split('@')[0]!, '@', el('wbr'), said.hello[2]!.split('@')[1]!), text(said.pothole, 'sm'), text(said.community, 'sm'))),
  ],
  body: () => [],
}
