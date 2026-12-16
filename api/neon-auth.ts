// Same-origin proxy for Neon Auth. A plain Vercel rewrite forwards the original Host header,
// which Neon rejects (INVALID_HOSTNAME); fetch() here sets the upstream host correctly.
// Serving auth from our own origin makes the session cookie first-party, which iOS Safari needs.
const UPSTREAM = 'https://ep-cool-bonus-aq9r1zdt.neonauth.c-8.us-east-1.aws.neon.tech/neondb/auth'

// Request headers that must not be forwarded as-is.
const DROP_REQUEST = new Set(['host', 'connection', 'content-length', 'accept-encoding', 'x-forwarded-host'])
// Response headers fetch() already decoded or that would be wrong after proxying.
const DROP_RESPONSE = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie'])

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    const path = (url.searchParams.get('path') ?? '').replace(/^\/+/, '')
    url.searchParams.delete('path')
    const query = url.searchParams.toString()
    const target = `${UPSTREAM}/${path}${query ? `?${query}` : ''}`

    const headers = new Headers()
    request.headers.forEach((value, key) => {
      if (!DROP_REQUEST.has(key.toLowerCase())) headers.set(key, value)
    })

    const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      redirect: 'manual',
    })

    const out = new Headers()
    upstream.headers.forEach((value, key) => {
      if (!DROP_RESPONSE.has(key.toLowerCase())) out.set(key, value)
    })
    // Cookies must stay host-only on our origin, so drop any Domain attribute Neon sets.
    for (const cookie of upstream.headers.getSetCookie()) {
      out.append('set-cookie', cookie.replace(/;\s*domain=[^;]*/i, ''))
    }

    return new Response(upstream.body, { status: upstream.status, headers: out })
  },
}
