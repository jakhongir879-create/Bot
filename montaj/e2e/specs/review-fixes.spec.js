import { test, expect, uploadAndWaitForText, FILES, API } from '../fixtures.js'

test.describe('web review fixes', () => {
  test('W2 typing then approving at once renders the new text', async ({ page, signIn }) => {
    await signIn({ credits: 100 })
    const id = await uploadAndWaitForText(page)
    await page.getByRole('textbox').first().fill('Darhol tasdiqlangan matn')
    await page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' }).click() // no wait for autosave
    await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 90_000 })
    expect(await (await page.request.get(`${API}/montages/${id}/srt`)).text()).toContain('Darhol tasdiqlangan matn')
  })

  test('W1 many quick edits end with the last one saved', async ({ page, signIn }) => {
    await signIn({ credits: 100 })
    const id = await uploadAndWaitForText(page)
    const box = page.getByRole('textbox').first()
    await box.fill('')
    await box.pressSequentially('oxirgi versiya', { delay: 15 })
    await page.waitForTimeout(2000)
    const m = await (await page.request.get(`${API}/montages/${id}`)).json()
    expect(m.transcript.find((s) => !s.cut).text).toBe('oxirgi versiya')
  })

  test('W3 a 200-second YouTube lesson is accepted (reels would refuse it)', async ({ page, signIn }) => {
    await signIn()
    await page.goto('/app/yangi/youtube/dars')
    await page.locator('input[type=file]:not([data-ref])').setInputFiles(FILES.long)
    await page.waitForURL(/\/app\/montaj\//)
    await page.getByRole('button', { name: /Bekor qilish/ }).click()
    await expect(page).toHaveURL(/\/app$/)
  })

  test('W4 a failed upload cancels its draft', async ({ page, signIn }) => {
    test.info().annotations.push({ type: 'expect-network-errors' })
    await signIn()
    await page.route('**/files/**', (r) => (r.request().method() === 'PUT' ? r.abort('failed') : r.continue()))
    await page.goto('/app/yangi/reels/sof')
    await page.locator('input[type=file]:not([data-ref])').setInputFiles(FILES.clip)
    await expect(page.getByText(/Yuklash uzildi/)).toBeVisible()
    await expect.poll(async () => (await (await page.request.get(`${API}/montages`)).json()).map((m) => m.status)).toEqual(['cancelled'])
  })

  test('W8 the X button stops an upload', async ({ page, signIn }) => {
    await signIn()
    await page.route('**/files/**', async (r) => { if (r.request().method() === 'PUT') { await new Promise((ok) => setTimeout(ok, 5000)); return r.continue().catch(() => {}) } return r.continue() })
    await page.goto('/app/yangi/reels/sof')
    await page.locator('input[type=file]:not([data-ref])').setInputFiles(FILES.clip)
    await page.getByRole('button', { name: 'Yuklashni bekor qilish' }).click()
    await expect(page.getByText('Yuklash bekor qilindi.')).toBeVisible()
    await expect.poll(async () => (await (await page.request.get(`${API}/montages`)).json()).map((m) => m.status)).toEqual(['cancelled'])
  })

  test('W6 the internal /design page is not in the production build', async ({ page }) => {
    await page.goto('/design')
    await expect(page.getByText('Sahifa topilmadi')).toBeVisible()
  })
})
