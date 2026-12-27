// Spanish and Vietnamese, on the beta only. The words are swapped in before the site's own code reads them.
// Each language has its own address, /es and /vi, and /en goes back to English. The choice is kept on this device and nowhere else.
import en from '../src/strings/en.json'
import es from './es.json'
import vi from './vi.json'
import './lang.css'

const LANGUAGES = { en: ['English', en], es: ['Español', es], vi: ['Tiếng Việt', vi] } as const
type Code = keyof typeof LANGUAGES
const KEY = 'language'

const { pathname, search, hash } = location
const asked = pathname.match(/^\/(en|es|vi)(?=\/|$)/)?.[1] as Code | undefined
const page = asked ? pathname.slice(asked.length + 1) || '/' : pathname

// A browser that blocks storage still gets the language in the address. It just isn't remembered.
let saved: string | null = null
try {
  saved = localStorage.getItem(KEY)
  if (asked) localStorage.setItem(KEY, asked)
} catch {}
const code = asked ?? (saved === 'es' || saved === 'vi' ? saved : 'en')

// The site's own links have no language in them, so a remembered one is added back here.
if (!asked && code !== 'en') location.replace(`/${code}${page}${search}${hash}`)
else {
  Object.assign(en, LANGUAGES[code][1])
  document.documentElement.lang = code
  await import('./box.ts')
  await import('../src/main.ts')
  const { el } = await import('../src/dom.ts')
  document.querySelector('footer')!.prepend(el('nav', { class: 'languages' },
    ...Object.entries(LANGUAGES).map(([to, [name]]) =>
      el('a', { href: `/${to}${page}${search}${hash}`, lang: to, ...(to === code && { 'aria-current': 'true' }) }, name))))
}
