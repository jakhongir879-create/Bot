// Instagram drivers. "graph": Instagram API with Instagram Login (business/creator accounts):
//   OAuth https://www.instagram.com/oauth/authorize -> api.instagram.com/oauth/access_token (short token)
//   -> graph.instagram.com/access_token?grant_type=ig_exchange_token (60-day token, refreshed before expiry)
//   publish: POST /{ig-user}/media (REELS with video_url, or IMAGE children + CAROUSEL) -> poll status_code
//   -> POST /{ig-user}/media_publish. Check field names against Meta's current docs when going live.
// "fake": the same interface for development and tests (records what would be sent).
import { config } from '../config.js'

const SCOPES = 'instagram_business_basic,instagram_business_content_publish'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function graph() {
  const V = config.IG_GRAPH_VERSION
  const G = `https://graph.instagram.com/${V}`
  async function call(method, url, params = {}) {
    const u = new URL(url)
    const body = method === 'GET' ? undefined : new URLSearchParams(params)
    if (method === 'GET') for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v)
    const r = await fetch(u, { method, body, signal: AbortSignal.timeout(60_000) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || j.error) throw Object.assign(new Error(`instagram ${r.status}: ${j.error?.message ?? 'error'}`.slice(0, 300)), { code: j.error?.code })
    return j
  }
  /** Waits until a media container is ready to publish (videos are processed by Instagram first). */
  async function ready(id, token, { tries = 60, every = 5000 } = {}) {
    for (let i = 0; i < tries; i++) {
      const s = await call('GET', `${G}/${id}`, { fields: 'status_code', access_token: token })
      if (s.status_code === 'FINISHED') return
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`instagram media ${s.status_code}`)
      await sleep(every)
    }
    throw new Error('instagram media not ready in time')
  }
  return {
    /** A container's state: FINISHED (ready), PUBLISHED (already posted), IN_PROGRESS, ERROR or EXPIRED. */
    async containerStatus(id, token) { return (await call('GET', `${G}/${id}`, { fields: 'status_code', access_token: token })).status_code },
    authorizeUrl: (state) => `https://www.instagram.com/oauth/authorize?${new URLSearchParams({
      client_id: config.IG_APP_ID, redirect_uri: config.IG_REDIRECT_URI, response_type: 'code', scope: SCOPES, state })}`,
    async exchange(code) {
      const short = await call('POST', 'https://api.instagram.com/oauth/access_token', {
        client_id: config.IG_APP_ID, client_secret: config.IG_APP_SECRET, grant_type: 'authorization_code', redirect_uri: config.IG_REDIRECT_URI, code })
      const long = await call('GET', 'https://graph.instagram.com/access_token', { grant_type: 'ig_exchange_token', client_secret: config.IG_APP_SECRET, access_token: short.access_token })
      const me = await call('GET', `${G}/me`, { fields: 'user_id,username', access_token: long.access_token })
      return { igUserId: String(me.user_id ?? short.user_id), username: me.username, token: long.access_token, expiresIn: long.expires_in }
    },
    async refresh(token) {
      const r = await call('GET', 'https://graph.instagram.com/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: token })
      return { token: r.access_token, expiresIn: r.expires_in }
    },
    /** hooks.onContainer(id) runs once the container exists; hooks.beforePublish() right before media_publish. */
    async publishReel({ igUserId, token, videoUrl, caption, containerId, hooks = {} }) {
      const c = containerId ? { id: containerId } : await call('POST', `${G}/${igUserId}/media`, { media_type: 'REELS', video_url: videoUrl, caption, share_to_feed: 'true', access_token: token })
      await hooks.onContainer?.(c.id)
      await ready(c.id, token)
      await hooks.beforePublish?.()
      const p = await call('POST', `${G}/${igUserId}/media_publish`, { creation_id: c.id, access_token: token })
      return { mediaId: p.id, permalink: (await call('GET', `${G}/${p.id}`, { fields: 'permalink', access_token: token }).catch(() => ({}))).permalink }
    },
    async publishCarousel({ igUserId, token, imageUrls, caption, containerId, hooks = {} }) {
      let id = containerId
      if (!id) {
        const children = []
        for (const url of imageUrls) children.push((await call('POST', `${G}/${igUserId}/media`, { image_url: url, is_carousel_item: 'true', access_token: token })).id)
        id = (await call('POST', `${G}/${igUserId}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption, access_token: token })).id
      }
      const c = { id }
      await hooks.onContainer?.(c.id)
      await ready(c.id, token, { tries: 24 })
      await hooks.beforePublish?.()
      const p = await call('POST', `${G}/${igUserId}/media_publish`, { creation_id: c.id, access_token: token })
      return { mediaId: p.id, permalink: (await call('GET', `${G}/${p.id}`, { fields: 'permalink', access_token: token }).catch(() => ({}))).permalink }
    },
  }
}

export const fakeLog = []
export const fakeContainers = new Map() // id -> status
function fake() {
  let n = 0
  async function publish(kind, a) {
    const id = a.containerId ?? `c-${++n}`
    if (!fakeContainers.has(id)) fakeContainers.set(id, 'FINISHED')
    await a.hooks?.onContainer?.(id)
    if (/xato/i.test(a.caption)) throw new Error('instagram 400: fake failure')
    await a.hooks?.beforePublish?.()
    if (fakeContainers.get(id) !== 'PUBLISHED') { fakeContainers.set(id, 'PUBLISHED'); fakeLog.push({ kind, ...a, containerId: id }) }
    if (/javob yo'qoldi/i.test(a.caption)) throw new Error('instagram: timeout after publish') // published, but the answer was lost
    return { mediaId: `m-${id}`, permalink: `https://www.instagram.com/${kind === 'reel' ? 'reel' : 'p'}/${id}/` }
  }
  return {
    authorizeUrl: (state) => `${config.API_PUBLIC_URL}/social/instagram/callback?code=fake&state=${encodeURIComponent(state)}`,
    async exchange() { return { igUserId: '17841400000000000', username: 'sinov_sahifa', token: 'fake-token', expiresIn: 60 * 86400 } },
    async refresh(token) { return { token, expiresIn: 60 * 86400 } },
    async containerStatus(id) { return fakeContainers.get(id) ?? 'EXPIRED' },
    publishReel: (a) => publish('reel', a),
    publishCarousel: (a) => publish('carousel', a),
  }
}

export const instagram = config.IG_DRIVER === 'graph' ? graph() : fake()
