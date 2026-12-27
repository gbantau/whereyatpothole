// Runs on Cloudflare. It starts the data job and the dev copy twice a day, because GitHub never did on its own schedule, and emails the owner any morning the numbers aren't from today.
const WORKFLOWS = 'https://api.github.com/repos/gbantau/whereyatpothole/actions/workflows'
export default {
  async scheduled({ cron }, { GITHUB_KEY, NUMBERS, EMAIL, OWNER }) {
    if (cron === '0 15 * * *') {
      const { checkedAt } = (await fetch(NUMBERS).then((reply) => reply.json()).catch(() => null)) ?? {}
      if (checkedAt === new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })) return
      return EMAIL.send({ from: 'hello@whereyatpothole.org', to: OWNER, subject: 'No pothole numbers today', text: `Last update: ${checkedAt ?? "couldn't be read"}. https://github.com/gbantau/whereyatpothole/actions/workflows/daily.yml` })
    }
    const headers = { authorization: `Bearer ${GITHUB_KEY}`, 'user-agent': 'whereyatpothole' }
    const start = (name) => fetch(`${WORKFLOWS}/${name}.yml/dispatches`, { method: 'POST', headers, body: '{"ref":"main"}' })
    const [daily, dev] = await Promise.all([start('daily'), start('dev')])
    if (!daily.ok || !dev.ok) throw new Error(`GitHub answered ${daily.status} for daily and ${dev.status} for dev`)
  },
}
