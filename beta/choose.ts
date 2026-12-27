// Which language this address is in. It runs before the site does, so the site reads the right words.
import en from '../src/strings/en.json'
import es from './es.json'
import vi from './vi.json'

// Each one's name, its screen-reader label, and the words short enough to keep a phone's top bar on one row.
export const LANGUAGES = {
  en: { name: 'English', label: 'Language', words: en, phone: { report: 'Report' } },
  es: { name: 'Español', label: 'Idioma', words: es, phone: { report: 'Reportar', about: 'Info' } },
  vi: { name: 'Tiếng Việt', label: 'Ngôn ngữ', words: vi, phone: { report: 'Báo cáo', scoreboard: 'Số liệu', about: 'Về tôi' } },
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
document.documentElement.lang = code
