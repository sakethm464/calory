// Meal photo storage. The object key is always built from the verified user id, so a caller can
// only ever reach their own folder.
//   PUT    /{mealId}        store a JPEG            → { path }
//   GET    /{mealId}        presigned view URL      → { url }
//   GET    /{mealId}?raw=1  the bytes (export)
//   DELETE /{mealId}        delete one
//   DELETE /                delete all of the caller's photos (wipe)
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { bytes, json, preflight, userIdFrom } from './shared/http.ts'

const BUCKET = 'meal-photos'
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const s3 = new S3Client({ forcePathStyle: true })

async function removeAll(userId: string) {
  for (;;) {
    const page = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: `${userId}/` }))
    const keys = (page.Contents ?? []).map((o) => ({ Key: o.Key! }))
    if (!keys.length) return
    const res = await s3.send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: keys } }))
    if (res.Errors?.length) throw new Error('delete failed')
  }
}

async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return preflight()

  const userId = await userIdFrom(req)
  if (!userId) return json({ error: 'unauthorized' }, 401)

  const url = new URL(req.url)
  const mealId = url.pathname.slice(1)

  if (!mealId && req.method === 'DELETE') {
    await removeAll(userId)
    return json({ ok: true })
  }
  if (!UUID.test(mealId)) return json({ error: 'bad_request' }, 400)

  const path = `${userId}/${mealId.toLowerCase()}.jpg`
  const object = { Bucket: BUCKET, Key: path }

  if (req.method === 'PUT') {
    if (Number(req.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES) return json({ error: 'too_large' }, 413)
    const body = new Uint8Array(await req.arrayBuffer())
    if (body.length > MAX_IMAGE_BYTES) return json({ error: 'too_large' }, 413)
    if (body[0] !== 0xff || body[1] !== 0xd8 || body[2] !== 0xff) return json({ error: 'bad_request' }, 400)
    await s3.send(new PutObjectCommand({ ...object, Body: body, ContentType: 'image/jpeg' }))
    return json({ path })
  }

  if (req.method === 'DELETE') {
    await s3.send(new DeleteObjectCommand(object))
    return json({ ok: true })
  }

  if (req.method === 'GET') {
    try {
      if (url.searchParams.has('raw')) {
        const res = await s3.send(new GetObjectCommand(object))
        return bytes(new Uint8Array(await res.Body!.transformToByteArray()), 'image/jpeg')
      }
      return json({ url: await getSignedUrl(s3, new GetObjectCommand(object), { expiresIn: 3600 }) })
    } catch (e) {
      if ((e as Error).name === 'NoSuchKey') return json({ error: 'not_found' }, 404)
      throw e
    }
  }

  return json({ error: 'bad_request' }, 405)
}

export default {
  fetch: (req: Request) =>
    handle(req).catch((e) => {
      console.error(e)
      return json({ error: 'unavailable' }, 503)
    }),
}
