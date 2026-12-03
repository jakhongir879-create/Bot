// File storage. r2 = Cloudflare R2 (S3 API, presigned URLs straight from the browser).
// local = disk + short-lived HMAC-signed URLs served by this API (dev and tests only).
import { createHmac, timingSafeEqual } from 'node:crypto'
import { mkdir, stat, rm, writeFile, readFile } from 'node:fs/promises'
import { createReadStream, createWriteStream } from 'node:fs'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import { config } from '../config.js'

const EXP_S = 15 * 60

function r2() {
  return import('@aws-sdk/client-s3').then(async (s3) => {
    const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner')
    const client = new s3.S3Client({
      region: 'auto', endpoint: `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: config.R2_ACCESS_KEY_ID, secretAccessKey: config.R2_SECRET_ACCESS_KEY },
    })
    const Bucket = config.R2_BUCKET
    return {
      async putUrl(key, contentType, size) {
        return getSignedUrl(client, new s3.PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: size }), { expiresIn: EXP_S })
      },
      async getUrl(key, filename) {
        return getSignedUrl(client, new s3.GetObjectCommand({ Bucket, Key: key,
          ResponseContentDisposition: filename ? `attachment; filename*=UTF-8''${encodeURIComponent(filename)}` : undefined }), { expiresIn: EXP_S })
      },
      async head(key) {
        try { const h = await client.send(new s3.HeadObjectCommand({ Bucket, Key: key })); return { size: h.ContentLength } } catch { return null }
      },
      async download(key, toPath) {
        const r = await client.send(new s3.GetObjectCommand({ Bucket, Key: key }))
        await pipeline(r.Body, createWriteStream(toPath))
      },
      async upload(key, fromPath, contentType) {
        await client.send(new s3.PutObjectCommand({ Bucket, Key: key, Body: createReadStream(fromPath), ContentType: contentType, ContentLength: (await stat(fromPath)).size }))
      },
      async putText(key, text, contentType) { await client.send(new s3.PutObjectCommand({ Bucket, Key: key, Body: text, ContentType: contentType })) },
      async remove(key) { await client.send(new s3.DeleteObjectCommand({ Bucket, Key: key })) },
    }
  })
}

const sig = (method, key, exp) => createHmac('sha256', config.JWT_SECRET).update(`${method}\n${key}\n${exp}`).digest('hex')
function local() {
  const root = path.resolve(config.LOCAL_STORAGE_DIR)
  const file = (key) => {
    const p = path.resolve(root, key)
    if (!p.startsWith(root + path.sep)) throw new Error('bad key')
    return p
  }
  const url = (method, key) => {
    const exp = Math.floor(Date.now() / 1000) + EXP_S
    return `${config.API_PUBLIC_URL}/files/${encodeURI(key)}?exp=${exp}&sig=${sig(method, key, exp)}`
  }
  return {
    file,
    verify(method, key, exp, s) {
      if (!exp || !s || Number(exp) < Date.now() / 1000) return false
      const a = Buffer.from(sig(method, key, exp), 'hex'), b = Buffer.from(String(s), 'hex')
      return a.length === b.length && timingSafeEqual(a, b)
    },
    async putUrl(key) { return url('PUT', key) },
    async getUrl(key) { return url('GET', key) },
    async head(key) { try { return { size: (await stat(file(key))).size } } catch { return null } },
    async download(key, toPath) { await writeFile(toPath, await readFile(file(key))) },
    async upload(key, fromPath) { await mkdir(path.dirname(file(key)), { recursive: true }); await writeFile(file(key), await readFile(fromPath)) },
    async putText(key, text) { await mkdir(path.dirname(file(key)), { recursive: true }); await writeFile(file(key), text) },
    async writeStream(key, stream, maxBytes) {
      await mkdir(path.dirname(file(key)), { recursive: true })
      let n = 0
      stream.on('data', (c) => { n += c.length; if (n > maxBytes) stream.destroy(new Error('too large')) })
      await pipeline(stream, createWriteStream(file(key)))
    },
    readStream(key) { return createReadStream(file(key)) },
    async remove(key) { await rm(file(key), { force: true }) },
  }
}

export const storage = config.STORAGE_DRIVER === 'r2' ? await r2() : local()
