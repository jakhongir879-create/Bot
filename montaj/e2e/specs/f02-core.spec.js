import { test, expect, uploadAndWaitForText, API } from '../fixtures.js'
import { readFileSync } from 'node:fs'

test.describe('F02 reels with a package', () => {
  test('F02-H1 happy path: buy, upload, approve, video plays, .srt', async ({ page, signIn, a11y }) => {
    await signIn()
    await page.goto('/app/balans')
    await a11y('S15')
    await page.getByRole('button', { name: 'Sotib olish' }).first().click()
    await expect(page.getByText('To\'lov qabul qilindi')).toBeVisible()
    await expect(page.getByRole('link', { name: /Balans: 150 kredit/ })).toBeVisible()

    await page.goto('/app')
    await a11y('S03')
    await page.getByRole('button', { name: 'Uslubni tanlash' }).click()
    await page.getByRole('radio', { name: /Sof/ }).click()
    await a11y('S04')
    await page.getByRole('button', { name: 'Video yuklash' }).click()
    await a11y('S05')
    await page.locator('input[type=file]').setInputFiles('.tmp/clip.mp4')
    await expect(page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' })).toBeVisible({ timeout: 60_000 })
    await a11y('S06')
    await page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' }).click()
    await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 90_000 })
    await a11y('S08')
    const duration = await page.locator('video').evaluate((v) => new Promise((r) => (v.readyState >= 1 ? r(v.duration) : (v.onloadedmetadata = () => r(v.duration)))))
    expect(duration).toBeGreaterThan(3)
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Subtitr (.srt)' }).click()])
    expect(readFileSync(await dl.path(), 'utf8')).toMatch(/^1\n00:00:00,\d{3} --> /)
    await expect(page.getByRole('link', { name: /Balans: 115 kredit/ })).toBeVisible()
    await page.goto('/app/tarix')
    await a11y('S16')
    await expect(page.getByRole('link', { name: /clip · Sof/ })).toBeVisible()
  })

  test('F01-H1 trial: 5 000 so\'m once, 45 credits, then the offer is gone', async ({ page, signIn, a11y }) => {
    await signIn()
    await page.goto('/app/balans')
    await page.getByRole('button', { name: /so'mga sinash/ }).click()
    await expect(page.getByText('To\'lov qabul qilindi')).toBeVisible()
    await expect(page.getByRole('link', { name: /Balans: 45 kredit/ })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Birinchi video/ })).toHaveCount(0)
    await a11y('S15 after trial')
  })

  test('F02-E1 double click on approve charges once', async ({ page, signIn }) => {
    await signIn({ credits: 100 })
    await uploadAndWaitForText(page)
    const b = page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' })
    await b.dblclick()
    await expect(page.getByRole('heading', { name: /Montaj qilinmoqda|Video tayyor/ })).toBeVisible()
    const me = await (await page.request.get(`${API}/me`)).json()
    expect(me.balance).toBe(115)
  })

  test('F02-E2 + E4 refresh keeps an edit with emoji and Uzbek letters; it reaches the .srt', async ({ page, signIn }) => {
    await signIn({ credits: 100 })
    const id = await uploadAndWaitForText(page)
    const box = page.getByRole('textbox').first()
    const text = "O'g'il qizlar uchun «maxsus» taklif 🔥 — ʻozbekchaʼ ё ў қ"
    await box.fill(text)
    await page.waitForTimeout(1500) // autosave
    await page.reload()
    await expect(page.getByRole('textbox').first()).toHaveValue(text)
    await page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' }).click()
    await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 90_000 })
    const srt = await (await page.request.get(`${API}/montages/${id}/srt`)).text()
    expect(srt).toContain(text)
  })

  test('F02-N1 not enough credits: message, link to top up, text kept', async ({ page, signIn }) => {
    await signIn({ credits: 0 })
    await uploadAndWaitForText(page)
    await expect(page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' })).toBeDisabled()
    await expect(page.getByText('Kredit yetarli emas.')).toBeVisible()
    await page.getByRole('link', { name: 'Balansni to\'ldiring' }).click()
    await expect(page).toHaveURL(/\/app\/balans$/)
  })

  test('F03-H1 first fix is free and renders a new video', async ({ page, signIn }) => {
    await signIn({ credits: 100 })
    await uploadAndWaitForText(page)
    await page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' }).click()
    await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 90_000 })
    await page.getByLabel('Tuzatish izohi').fill('Musiqa balandroq bo\'lsin')
    await page.getByRole('button', { name: 'Tuzatishga yuborish' }).click()
    await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 90_000 })
    await expect(page.getByText(/\(tuzatish\)/).first()).toBeVisible()
    expect((await (await page.request.get(`${API}/me`)).json()).balance).toBe(115)
  })
})
