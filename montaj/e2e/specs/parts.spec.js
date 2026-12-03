import { test, expect, FILES, API } from '../fixtures.js'

test.describe('multi-part upload (hook + main + CTA)', () => {
  test('three parts are joined in order into one reels', async ({ page, signIn, a11y }) => {
    await signIn({ credits: 100 })
    await page.goto('/app/yangi/reels/sof')
    await page.getByRole('radio', { name: 'Qismlar bilan' }).click()
    await a11y('S05 parts')
    await expect(page.getByRole('button', { name: 'Yuklash' })).toBeDisabled() // main part is required
    await page.locator('input[type=file][aria-label="Hook (boshlanishi)"]').setInputFiles(FILES.clip)
    await page.locator('input[type=file][aria-label="Asosiy qism"]').setInputFiles(FILES.clip)
    await page.locator('input[type=file][aria-label="CTA (yakuni)"]').setInputFiles(FILES.clip)
    await expect(page.getByText('Jami: 24 s')).toBeVisible()
    await page.getByRole('button', { name: 'Olib tashlash: CTA (yakuni)' }).click()
    await expect(page.getByText('Jami: 16 s')).toBeVisible()
    await page.locator('input[type=file][aria-label="CTA (yakuni)"]').setInputFiles(FILES.clip)
    await page.getByRole('button', { name: 'Yuklash' }).click()
    await page.waitForURL(/\/app\/montaj\//)
    await expect(page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' })).toBeVisible({ timeout: 90_000 })
    const id = page.url().split('/').pop()
    const m = await (await page.request.get(`${API}/montages/${id}`)).json()
    expect(m.durationMs).toBeGreaterThan(23_000) // 3 × 8 s joined
    expect(m.durationMs).toBeLessThan(25_500)
  })

  test('parts longer than 3 minutes together are refused before upload', async ({ page, signIn }) => {
    await signIn()
    await page.goto('/app/yangi/reels/sof')
    await page.getByRole('radio', { name: 'Qismlar bilan' }).click()
    await page.locator('input[type=file][aria-label="Asosiy qism"]').setInputFiles(FILES.long) // 200 s
    await page.getByRole('button', { name: 'Yuklash' }).click()
    await expect(page.getByRole('alert')).toHaveText(/Qismlar jami 4 daqiqa/)
    expect(await (await page.request.get(`${API}/montages`)).json()).toEqual([])
  })

  test('YouTube lessons do not offer parts', async ({ page, signIn }) => {
    await signIn()
    await page.goto('/app/yangi/youtube/dars')
    await expect(page.getByRole('radio', { name: 'Qismlar bilan' })).toHaveCount(0)
  })
})
