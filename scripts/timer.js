// Runs on Cloudflare, twice a day. It starts the data job and the dev copy, because GitHub never started them on its own schedule.
const WORKFLOWS = 'https://api.github.com/repos/gbantau/whereyatpothole/actions/workflows'
export default {
  async scheduled(_event, { GITHUB_KEY }) {
    const headers = { authorization: `Bearer ${GITHUB_KEY}`, 'user-agent': 'whereyatpothole' }
    for (const name of ['daily', 'dev']) {
      const { ok, status } = await fetch(`${WORKFLOWS}/${name}.yml/dispatches`, { method: 'POST', headers, body: '{"ref":"main"}' })
      if (!ok) throw new Error(`GitHub answered ${status} for ${name}.yml`)
    }
  },
}
