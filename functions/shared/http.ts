// CORS + JWT verification shared by the Neon Functions. Function URLs are public, so every
// request that does work must pass `userIdFrom` first.
import { createRemoteJWKSet, jwtVerify } from 'jose'

const cors = {
  'access-control-allow-origin': process.env.ALLOWED_ORIGIN || '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
}

export const preflight = () => new Response(null, { status: 204, headers: cors })

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'content-type': 'application/json' },
  })
}

export function bytes(body: Uint8Array<ArrayBuffer>, contentType: string) {
  return new Response(body, { headers: { ...cors, 'content-type': contentType } })
}

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined

/** User id from a verified Neon Auth token, or null. Never trust an id from the request itself. */
export async function userIdFrom(req: Request): Promise<string | null> {
  const header = req.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return null
  jwks ??= createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL!))
  try {
    const { payload } = await jwtVerify(header.slice(7), jwks, {
      issuer: new URL(process.env.NEON_AUTH_BASE_URL!).origin,
    })
    // Anonymous Data API tokens are not users.
    if (payload.role !== 'authenticated') return null
    return payload.sub ?? null
  } catch {
    return null
  }
}
