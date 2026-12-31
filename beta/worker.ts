// Runs only on the beta. Turns a tester's note into an issue in the owner's private repository.
const ISSUES = 'https://api.github.com/repos/gbantau/where-yat-pothole/issues'
const FIELDS = ['kind', 'text', 'page', 'address', 'device', 'version', 'problem'] as const

/** Who is signed in. Cloudflare checks the sign-in and adds this header before a request gets here. */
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
    if (!note || !FIELDS.every((name) => typeof note[name] === 'string' && note[name].trim() && note[name].length <= 2000)) return answer(400)
    // A screenshot is only ever the letters of a JPEG, so it can't write anything else into the issue.
    const shot = note.shot ?? ''
    if (typeof shot !== 'string' || shot.length > 60_000 || !/^(\/9j\/[A-Za-z0-9+/=]*)?$/.test(shot)) return answer(400)
    // Indented, so GitHub shows it as typed: no links, pictures or @names that notify someone.
    const typed = [note.text, '', ...FIELDS.slice(2).map((name) => `${name}: ${note[name]}`), `from: ${from}`]
    const post = (url: string, content: object) =>
      fetch(url, { method: 'POST', headers: { authorization: `Bearer ${FEEDBACK_KEY}`, 'user-agent': 'whereyatpothole' }, body: JSON.stringify(content) })
    const reply = await post(ISSUES, {
      title: `${note.kind}: ${note.page}`.slice(0, 200),
      body: typed.join('\n').replace(/^/gm, '    '),
      labels: ['beta feedback'],
    })
    if (!reply.ok) return answer(502)
    const { number } = await reply.json() as { number: number }
    if (!shot) return Response.json({ number })
    // GitHub takes no files here, so the picture goes in a comment as text.
    const added = await post(`${ISSUES}/${number}/comments`, { body: `Screenshot (JPEG, base64):\n\n\`\`\`\n${shot}\n\`\`\`` }).catch(() => null)
    return Response.json({ number, lost: !added?.ok })
  },
}
