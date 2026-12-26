// Runs only on the beta. Turns a tester's note into an issue in the owner's private repository.
const ISSUES = 'https://api.github.com/repos/gbantau/where-yat-pothole/issues'
const FIELDS = ['kind', 'text', 'page', 'address', 'device', 'version', 'problem'] as const

/** Who is signed in. Cloudflare checks the sign-in and adds this header before a request gets here, so with the sign-in off nobody gets in. */
function tester(request: Request): string | undefined {
  try {
    const [, claims] = request.headers.get('cf-access-jwt-assertion')!.split('.')
    return JSON.parse(atob(claims!.replace(/-/g, '+').replace(/_/g, '/'))).email
  } catch {
    return undefined
  }
}

const answer = (status: number) => new Response(null, { status })

export default {
  async fetch(request: Request, { FEEDBACK_KEY }: { FEEDBACK_KEY?: string }) {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/feedback') return answer(404)
    const from = tester(request)
    // Only our own page may send, so another site can't use a tester's sign-in.
    if (!from || request.headers.get('sec-fetch-site') !== 'same-origin') return answer(403)
    const note = await request.json().catch(() => null) as Record<string, unknown> | null
    if (!note?.text || !FIELDS.every((name) => typeof note[name] === 'string' && note[name].length <= 2000)) return answer(400)
    // Indented, so GitHub shows it as typed: no links, pictures or @names that notify someone.
    const typed = [note.text, '', ...FIELDS.slice(2).map((name) => `${name}: ${note[name]}`), `from: ${from}`]
    const reply = await fetch(ISSUES, {
      method: 'POST',
      headers: { authorization: `Bearer ${FEEDBACK_KEY}`, 'user-agent': 'whereyatpothole' },
      body: JSON.stringify({
        title: `${note.kind}: ${note.page}`.slice(0, 200),
        body: typed.join('\n').replace(/^/gm, '    '),
        labels: ['beta feedback'],
      }),
    })
    if (!reply.ok) return answer(502)
    const { number } = await reply.json() as { number: number }
    return Response.json({ number })
  },
}
