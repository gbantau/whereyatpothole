// Runs on Cloudflare, twice a day. It starts the data job and the dev copy, because GitHub never started them on its own schedule.
const WORKFLOWS = 'https://api.github.com/repos/gbantau/whereyatpothole/actions/workflows'
export default {
  async scheduled(_event, { GITHUB_KEY }) {
    const headers = { authorization: `Bearer ${GITHUB_KEY}`, 'user-agent': 'whereyatpothole' }
    const start = (name) => fetch(`${WORKFLOWS}/${name}.yml/dispatches`, { method: 'POST', headers, body: '{"ref":"main"}' })
    const [daily, dev] = await Promise.all([start('daily'), start('dev')])
    if (!daily.ok || !dev.ok) throw new Error(`GitHub answered ${daily.status} for daily and ${dev.status} for dev`)
  },
}
