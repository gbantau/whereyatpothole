// Runs on Cloudflare, apart from the site. Twice a day it emails the owner how many people visited yesterday and today so far.
const day = (date) => date.toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })
/** When a day starts in New Orleans: 05:00 UTC in summer, 06:00 in winter. */
const start = (date) => ['05', '06'].map((hour) => new Date(`${day(date)}T${hour}:00:00Z`)).find((time) => day(time) !== day(new Date(time - 1)))
// Anyone can fake where they came from, and a made-up site name can spell out a sentence, so the email only ever uses these names.
const SITES = ['google', 'bing', 'duckduckgo', 'instagram', 'facebook', 'threads', 'reddit', 'nextdoor', 'youtube', 'tiktok', 'linkedin', 'nola', 'wwno', 'wwltv', 'fox8live', 'wdsu', 'wgno']
const site = (host) => (host ? SITES.find((name) => name === host.split('.').at(-2)) ?? 'other sites' : 'a typed, texted or unknown link')
const WHEN = 'datetime_geq: $from, datetime_lt: $to'
const PAGES = `rumPageloadEventsAdaptiveGroups(limit: 100, orderBy: [sum_visits_DESC], filter: { requestHost: "whereyatpothole.org", bot: 0, ${WHEN} })`
const QUERY = `query ($account: string, $zone: string, $from: Time, $to: Time) { viewer {
  accounts(filter: { accountTag: $account }) { all: ${PAGES} { count sum { visits } } from: ${PAGES} { sum { visits } dimensions { refererHost } } }
  zones(filter: { zoneTag: $zone }) { scans: httpRequestsAdaptiveGroups(limit: 2, filter: { clientRequestPath_in: ["/S", "/Y"], clientDeviceType: "mobile", ${WHEN} }) { count dimensions { clientRequestPath } } } } }`

async function count(name, from, to, { ANALYTICS_KEY, ACCOUNT, ZONE }) {
  const body = JSON.stringify({ query: QUERY, variables: { account: ACCOUNT, zone: ZONE, from, to } })
  const reply = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: { authorization: `Bearer ${ANALYTICS_KEY}` }, body })
  const { data, errors } = await reply.json()
  const [account, zone] = [data?.viewer?.accounts?.[0], data?.viewer?.zones?.[0]]
  if (errors?.length || !account || !zone) throw new Error(errors?.[0]?.message ?? `Cloudflare answered ${reply.status} without the counts`)
  const { all: [all], from: sources } = account
  const places = Map.groupBy(sources.filter(({ sum }) => sum.visits), ({ dimensions }) => site(dimensions.refererHost))
  const scans = (path) => zone.scans.find(({ dimensions }) => dimensions.clientRequestPath === path)?.count ?? 'none counted'
  return [
    `${name}: ${all ? `${all.sum.visits} visits, ${all.count} pages seen` : 'no visit count yet'}`,
    ...[...places].map(([name, rows]) => `- from ${name}: ${rows.reduce((total, { sum }) => total + sum.visits, 0)}`),
    `- sticker scans: ${scans('/S')}, yard sign scans: ${scans('/Y')}`,
  ]
}

export default {
  async scheduled(_event, env) {
    const now = new Date()
    const today = start(now)
    const lines = await Promise.all([count(`Yesterday, ${day(new Date(today - 1))}`, start(new Date(today - 1)), today, env), count('Today so far', today, now, env)])
      .then((both) => both.flat(), (error) => [`Couldn't read the counts: ${error.message}`])
    const text = [...lines, '', "Visits leave out most bots. Your own visits count. Don't add scans to visits: a scan is usually a visit too."].join('\n')
    await env.EMAIL.send({ from: 'hello@whereyatpothole.org', to: env.OWNER, subject: `Pothole site visits, ${day(now)}`, text })
  },
}
