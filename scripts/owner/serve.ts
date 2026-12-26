// The owner's page: npm run owner. Only this computer can open it. Raw city data can hold names, so nothing is saved.
import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { stripTypeScriptTypes } from 'node:module'
import counts from '../../data/city-counts.json' with { type: 'json' }
import type { StreetRow } from '../../pipeline/clean.ts'
import { POTHOLES, fetchRows } from '../../pipeline/run.ts'
import { look, type City, type Column } from './look.ts'

const PORT = 4312
const DATASET = '2jgv-pqrq'
const file = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8')
const design = (name: string) => readFileSync(new URL(`../../design/${name}`, import.meta.url))

const city = <T>(path: string) => fetch(`https://data.nola.gov/${path}`, { signal: AbortSignal.timeout(90_000) }).then((reply) => reply.json() as Promise<T>)

async function data() {
  const [rows, streets, reasons, about] = await Promise.all([
    fetchRows<City>('311', DATASET, '*', POTHOLES),
    fetchRows<StreetRow>('Street file', 'fdkj-rjrv', 'fullnameabv,fromleft,toleft,fromright,toright,the_geom'),
    city<{ request_reason?: string; n: string }[]>(`resource/${DATASET}.json?$select=request_reason,count(*) as n&$group=request_reason&$order=n desc`),
    city<{ columns: Column[]; rowsUpdatedAt: number }>(`api/views/${DATASET}.json`),
  ])
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })
  return { ...look(rows, about.columns, streets, today, counts.weeklyGoals[0]!.from), reasons, updated: about.rowsUpdatedAt }
}
export type Data = Awaited<ReturnType<typeof data>>

type Body = string | Buffer
const PAGES: Record<string, () => [type: string, body: Body] | Promise<[string, Body]>> = {
  '/': () => ['text/html', file('page.html')],
  '/page.js': () => ['text/javascript', stripTypeScriptTypes(file('page.ts'))],
  '/logo.svg': () => ['image/svg+xml', design('icons/logo.svg')],
  '/text.woff2': () => ['font/woff2', design('fonts/outfit-latin-wght-normal.woff2')],
  '/data': async () => ['application/json', JSON.stringify(await data())],
}

createServer(async ({ url, headers }, response) => {
  // Another website could point its own name at this computer, so answer only to ours.
  const page = headers.host === `localhost:${PORT}` && PAGES[url ?? '']
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; font-src 'self'; img-src 'self'; frame-ancestors 'none'")
  if (!page) return response.writeHead(404).end()
  try {
    const [type, body] = await page()
    response.setHeader('Content-Type', type.startsWith('text') ? `${type}; charset=utf-8` : type).end(body)
  } catch {
    response.writeHead(502).end()
  }
}).listen(PORT, 'localhost', () => {
  console.log(`Owner's page: http://localhost:${PORT}  (Control+C to stop)`)
  execFile('open', [`http://localhost:${PORT}`], () => {})
})
