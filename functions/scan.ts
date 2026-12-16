// AI proxy: photo in, structured meal estimate out. Holds the only copy of GOOGLE_API_KEY.
// Auth: user id comes from the verified JWT (never the request body).
// Cap: 50 scans / user / UTC day via public.increment_scan (counted before the Gemini call).
import { attachDatabasePool } from '@neon/functions'
import pg from 'pg'
import { json, preflight, userIdFrom } from './shared/http.ts'
import { scanResultSchema, type ScanErrorCode } from './shared/scanSchema.ts'

const DAILY_LIMIT = Number(process.env.SCAN_DAILY_LIMIT || '50')
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash'
const GEMINI_TIMEOUT_MS = 20_000

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 })
attachDatabasePool(pool)

const fail = (error: ScanErrorCode, status: number, extra: Record<string, unknown> = {}) =>
  json({ error, ...extra }, status)

const SYSTEM_PROMPT = `You are a nutrition estimator. Given a photo of a meal, return ONLY JSON matching the schema.
label: 2-4 words. calories_kcal: integer for the whole plate. confidence: 0-1.
ingredients: visible components with estimated grams and kcal (null if unknown).
macros: protein_g, carbs_g, fat_g for the whole plate (null if unknown).
If you cannot identify the meal, set confidence to 0 and return your best guess.`

const num = { type: 'NUMBER', nullable: true }
const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    label: { type: 'STRING' },
    calories_kcal: { type: 'INTEGER' },
    confidence: { type: 'NUMBER' },
    ingredients: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { name: { type: 'STRING' }, grams: num, kcal: num },
        required: ['name'],
      },
    },
    macros: {
      type: 'OBJECT',
      properties: { protein_g: num, carbs_g: num, fat_g: num },
    },
  },
  required: ['label', 'calories_kcal', 'confidence', 'ingredients', 'macros'],
}

/** Decoded byte length of a base64 string without decoding it. */
function base64Bytes(b64: string): number {
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.floor((b64.length * 3) / 4) - pad
}

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return preflight()
  if (req.method !== 'POST') return fail('bad_request', 405)

  const googleKey = process.env.GOOGLE_API_KEY
  if (!googleKey) return fail('unavailable', 503)

  // 1. Who is calling? Verified JWT only.
  const userId = await userIdFrom(req)
  if (!userId) return fail('unauthorized', 401)

  // 2. Validate payload.
  let imageBase64: string
  try {
    const body = await req.json()
    if (typeof body?.image_base64 !== 'string' || body.image_base64.length === 0) throw new Error()
    imageBase64 = body.image_base64
  } catch {
    return fail('bad_request', 400)
  }
  if (base64Bytes(imageBase64) > MAX_IMAGE_BYTES) return fail('too_large', 413)

  // 3. Daily cap (atomic; counted before the AI call, no refund on failure).
  const today = new Date().toISOString().slice(0, 10)
  let used: number | null
  try {
    const res = await pool.query('select public.increment_scan($1, $2, $3) as used', [userId, today, DAILY_LIMIT])
    used = res.rows[0].used
  } catch (e) {
    console.error(e)
    return fail('unavailable', 503)
  }
  if (used === null) return fail('user_cap', 429, { usage: { used: DAILY_LIMIT, limit: DAILY_LIMIT } })

  // 4. Gemini.
  let gemini: Response
  try {
    gemini = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': googleKey },
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: 'user',
              parts: [
                { text: 'Estimate this meal.' },
                { inlineData: { mimeType: 'image/jpeg', data: imageBase64 } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
            temperature: 0.2,
          },
        }),
      },
    )
  } catch {
    return fail('ai_failed', 502)
  }
  if (gemini.status === 429) return fail('ai_quota', 429)
  if (!gemini.ok) return fail(gemini.status >= 500 ? 'unavailable' : 'ai_failed', 502)

  // 5. Validate and forward.
  try {
    const payload = await gemini.json()
    const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text
    const parsed = scanResultSchema.parse(JSON.parse(text))
    return json({ result: parsed, model: MODEL, usage: { used, limit: DAILY_LIMIT } })
  } catch {
    return fail('ai_failed', 502)
  }
}

export default { fetch: handle }
