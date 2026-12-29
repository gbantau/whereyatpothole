// Which language this address is in. It runs before the site does, so the site reads the right words.
import en from '../src/strings/en.json'
import es from './es.json'
import vi from './vi.json'
import short from './short.json'

// Each one's own name and words. short.json has the screen-reader label, the privacy sentence and the words that keep a phone's top bar on one row.
export const LANGUAGES = {
  en: { name: 'English', words: en, ...short.en },
  es: { name: 'Español', words: es, ...short.es },
  vi: { name: 'Tiếng Việt', words: vi, ...short.vi },
}
type Code = keyof typeof LANGUAGES
const KEY = 'language'

const { pathname, search, hash } = location
const asked = pathname.match(/^\/(en|es|vi)(?=\/|$)/)?.[1] as Code | undefined
export const page = asked ? pathname.slice(asked.length + 1) || '/' : pathname

// A browser that blocks storage still gets the language in the address, until a link without one.
let saved: string | null = null
try {
  saved = localStorage.getItem(KEY)
  if (asked) localStorage.setItem(KEY, asked)
} catch {}
export const code: Code = asked ?? (saved === 'es' || saved === 'vi' ? saved : 'en')

// Words go into the objects already there, so whatever holds on to one of them reads the new words too.
function translate(from: Record<string, any>, to: Record<string, any>) {
  for (const [key, value] of Object.entries(to))
    if (typeof value === 'object') translate(from[key], value)
    else from[key] = value
}

// The site's own links have no language in them, so a remembered one is put back in the address, without loading again.
if (!asked && code !== 'en') history.replaceState(history.state, '', `/${code}${page}${search}${hash}`)
translate(en, LANGUAGES[code].words)
// The beta alone remembers a language, so only its About page says so, at the end of the privacy answer.
en.about.how[2]![1] += ` ${LANGUAGES[code].remembers}`
document.documentElement.lang = code
