import { test as base, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFileSync } from 'node:fs'

export const API = 'http://localhost:8181'
export const FILES = { clip: '.tmp/clip.mp4', long: '.tmp/long.mp4', png: '.tmp/rasm.png', longName: `.tmp/${JSON.parse(readFileSync('.tmp/names.json', 'utf8')).longName}` }
let seq = 0
// unique Telegram ids per test so tests never share an account
export const newUserId = (info) => 100_000 + info.workerIndex * 10_000 + info.parallelIndex * 1000 + (++seq)

// Outside services this sandbox cannot reach (Telegram SDK, Google Fonts) are not app errors.
const EXTERNAL = /telegram\.org|fonts\.googleapis|fonts\.gstatic/

export const test = base.extend({
  guard: [async ({ page }, use, info) => {
    const problems = []
    // tests that cut the network on purpose mark themselves: their own aborted requests are not app errors
    const netExpected = () => info.annotations.some((a) => a.type === 'expect-network-errors')
    page.on('console', (m) => {
      if (m.type() !== 'error') return
      const where = m.location()?.url ?? ''
      if (EXTERNAL.test(where) || EXTERNAL.test(m.text()) || /ERR_TUNNEL_CONNECTION_FAILED|ERR_INTERNET_DISCONNECTED/.test(m.text())) return
      // 4xx answers are expected in negative tests; the app shows them as messages
      if (/status of 4\d\d/.test(m.text())) return
      if (netExpected() && /net::ERR_(FAILED|ABORTED)/.test(m.text())) return
      problems.push(`console: ${m.text()}`)
    })
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
    page.on('response', (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`) })
    await use(problems)
    expect(problems, 'console errors / 5xx').toEqual([])
  }, { auto: true }],

  /** Signs a fresh Telegram user in (dev sign-in on the API; the cookie is shared with the page). */
  signIn: async ({ page }, use, info) => {
    await use(async ({ credits = 0, id = newUserId(info) } = {}) => {
      const r = await page.request.post(`${API}/auth/dev`, { data: { id, first_name: 'Sinov' } })
      expect(r.ok()).toBeTruthy()
      for (let i = 0; i < Math.ceil(credits / 150); i++) { // one 'bloger' pack = 150 credits
        const p = await (await page.request.post(`${API}/payments`, { data: { packageSlug: 'bloger', provider: 'payme' } })).json()
        expect((await page.request.post(`${API}/payments/${p.payment.id}/test-complete`)).ok()).toBeTruthy()
      }
      return id
    })
  },

  a11y: async ({ page }, use) => {
    await use(async (label) => {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact))
        .map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)
      expect.soft(bad, `axe on ${label}`).toEqual([])
    })
  },
})
export { expect }

/** Upload on S05 and wait for S06 with the text ready. */
export async function uploadAndWaitForText(page, file = FILES.clip, style = 'sof') {
  await page.goto(`/app/yangi/${style === 'dars' ? 'youtube' : 'reels'}/${style}`)
  await page.locator('input[type=file]:not([data-ref])').setInputFiles(file)
  await page.waitForURL(/\/app\/montaj\//)
  await expect(page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' })).toBeVisible({ timeout: 60_000 })
  return page.url().split('/').pop()
}
