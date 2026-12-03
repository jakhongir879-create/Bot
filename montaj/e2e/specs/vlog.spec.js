import { test, expect, API } from '../fixtures.js'

test('vlog: pick several clips at once, short shots, no captions, music, one 9:16 video', async ({ page, signIn, a11y }) => {
  test.setTimeout(180_000)
  await signIn({ credits: 100 })
  await page.goto('/app')
  await page.getByRole('radio', { name: /Vlog/ }).click()
  await page.getByRole('button', { name: 'Uslubni tanlash' }).click()
  await page.getByRole('button', { name: 'Video yuklash' }).click()
  await expect(page.getByText('Bir nechta video birdaniga · 10 tagacha')).toBeVisible()
  await expect(page.getByLabel('Namuna video')).toHaveCount(0)
  await page.locator('input[type=file]:not([data-ref])').setInputFiles(['.tmp/clip.mp4', '.tmp/clip.mp4', '.tmp/clip.mp4'])
  await expect(page.getByRole('heading', { name: 'Lavhalarni tekshiring' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' })).toBeVisible({ timeout: 90_000 })
  const id = page.url().split('/').pop()
  await expect(page.getByText("Subtitr: yo'q")).toBeVisible()
  await expect(page.getByText('Musiqa: Quvnoq')).toBeVisible()
  await expect(page.getByText('3-lavha', { exact: true })).toBeVisible()
  await a11y('S06 vlog')
  await page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' }).click()
  await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 120_000 })
  expect((await (await page.request.get(`${API}/me`)).json()).balance).toBe(115) // 150 - 35
})
