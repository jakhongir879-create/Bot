import { test, expect, API } from '../fixtures.js'

test('subtitles only: pick the type, per-minute price, video not cut', async ({ page, signIn, a11y }) => {
  await signIn({ credits: 100 })
  await page.goto('/app')
  await page.getByRole('radio', { name: /Faqat subtitr/ }).click()
  await page.getByRole('button', { name: 'Uslubni tanlash' }).click()
  await expect(page).toHaveURL(/\/app\/yangi\/subtitle$/)
  await expect(page.getByText('har daqiqa uchun')).toBeVisible()
  await a11y('S04 subtitle')
  await page.getByRole('button', { name: 'Video yuklash' }).click()
  await expect(page.getByText('MP4 yoki MOV · 30 daqiqagacha')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Qismlar bilan' })).toHaveCount(0)
  await page.locator('input[type=file]:not([data-ref])').setInputFiles('.tmp/clip.mp4')
  await expect(page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' })).toBeVisible({ timeout: 60_000 })
  const id = page.url().split('/').pop()
  await page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' }).click()
  await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 90_000 })
  expect((await (await page.request.get(`${API}/me`)).json()).balance).toBe(147)
  const m = await (await page.request.get(`${API}/montages/${id}`)).json()
  const dur = await page.locator('video').evaluate((v) => new Promise((r) => (v.readyState >= 1 ? r(v.duration) : (v.onloadedmetadata = () => r(v.duration)))))
  expect(Math.abs(dur * 1000 - m.durationMs)).toBeLessThan(200) // nothing cut
})
