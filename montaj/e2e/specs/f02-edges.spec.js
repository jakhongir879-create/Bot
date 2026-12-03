import { test, expect, uploadAndWaitForText, FILES, API } from '../fixtures.js'

test.describe('F02 edge and negative cases', () => {
  test('F02-E3 back from upload to styles creates nothing', async ({ page, signIn }) => {
    await signIn()
    await page.goto('/app/yangi/reels')
    await page.getByRole('button', { name: 'Video yuklash' }).click()
    await page.goBack()
    await expect(page.getByRole('radio', { name: /Sarlavha/ })).toBeVisible()
    expect(await (await page.request.get(`${API}/montages`)).json()).toEqual([])
  })

  test('F02-E7 + E8 too long and wrong type are refused before upload', async ({ page, signIn }) => {
    await signIn()
    await page.goto('/app/yangi/reels/sof')
    await page.locator('input[type=file]:not([data-ref])').setInputFiles(FILES.long)
    await expect(page.getByText(/daqiqa\. Reels uchun 3 daqiqagacha/)).toBeVisible()
    await page.locator('input[type=file]:not([data-ref])').setInputFiles(FILES.png)
    await expect(page.getByText('Faqat MP4 yoki MOV fayl qabul qilinadi.')).toBeVisible()
    expect(await (await page.request.get(`${API}/montages`)).json()).toEqual([])
  })

  test('F02-E6 a 120-character file name does not break the layout', async ({ page, signIn }) => {
    await signIn()
    await uploadAndWaitForText(page, FILES.longName)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    expect(overflow).toBe(false)
    await page.goto('/app/tarix')
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false)
  })

  test('F02-E9 offline during upload shows a clear error and can retry', async ({ page, context, signIn }) => {
    await signIn()
    await page.goto('/app/yangi/reels/sof')
    await expect(page.getByText('Videoni shu yerga tashlang yoki tanlang')).toBeVisible()
    await context.setOffline(true)
    await page.locator('input[type=file]:not([data-ref])').setInputFiles(FILES.clip)
    await expect(page.getByText(/Internet|uzildi/)).toBeVisible()
    await context.setOffline(false)
    await page.locator('input[type=file]:not([data-ref])').setInputFiles(FILES.clip)
    await page.waitForURL(/\/app\/montaj\//)
  })

  test('F02-E9b network down when a page loads: "no internet" with retry, not the sign-in page', async ({ page, context, signIn }) => {
    await signIn()
    await page.goto('/kirish') // any page, so the app code is cached
    await context.setOffline(true)
    await page.evaluate(() => history.pushState({}, '', '/app/tarix'))
    await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')))
    await expect(page.getByText(/Internet aloqasi yo'q/)).toBeVisible({ timeout: 20_000 })
    await expect(page).toHaveURL(/\/app\/tarix$/)
    await context.setOffline(false)
    await page.getByRole('button', { name: 'Qayta urinish' }).click()
    await expect(page.getByRole('heading', { name: 'Montajlar' })).toBeVisible()
  })

  test('F02-E10 signed out mid-flow: sent to sign-in with the page to return to', async ({ page, context, signIn }) => {
    await signIn()
    await page.goto('/app/tarix')
    await context.clearCookies()
    await page.evaluate(() => sessionStorage.clear())
    await page.goto('/app/balans')
    await expect(page).toHaveURL(/\/kirish\?next=%2Fapp%2Fbalans/)
    await page.getByRole('button', { name: 'Telegram orqali kirish' }).click()
    await expect(page).toHaveURL(/\/app\/balans$/)
  })

  test('F02-E11 another user\'s montage URL shows "not found"', async ({ page, browser, signIn }) => {
    await signIn({ credits: 100 })
    const id = await uploadAndWaitForText(page)
    const other = await browser.newPage()
    const r = await other.request.post(`${API}/auth/dev`, { data: { id: 999_001, first_name: 'Boshqa' } })
    expect(r.ok()).toBeTruthy()
    await other.goto(`/app/montaj/${id}`)
    await expect(other.getByRole('heading', { name: 'Montaj topilmadi' })).toBeVisible()
    await expect(other.getByText('Ko\'pchilik')).toHaveCount(0)
    await other.close()
  })

  test('F02-E12 a 4th montage while 3 are active shows the limit message', async ({ page, signIn }) => {
    await signIn()
    for (let i = 0; i < 3; i++) await uploadAndWaitForText(page)
    await page.goto('/app/yangi/reels/sof')
    await page.locator('input[type=file]:not([data-ref])').setInputFiles(FILES.clip)
    await expect(page.getByText(/Bir vaqtda 3 tagacha montaj/)).toBeVisible()
  })

  test('F02-E13 keyboard only: from the home screen to an approved montage', async ({ page, signIn }) => {
    test.skip(test.info().project.name === 'mobile', 'keyboard flow is a desktop case')
    await signIn({ credits: 100 })
    await page.goto('/app')
    await page.getByRole('radio', { name: /Reels/ }).focus()
    await page.keyboard.press('Tab') // leaves the radio group
    await expect(page.getByRole('button', { name: 'Uslubni tanlash' })).toBeFocused()
    await page.keyboard.press('Enter')
    await page.getByRole('radio', { name: /Sof/ }).focus()
    // Radix moves focus on a timer: hold the key like a person does (press() releases at once)
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(80); await page.keyboard.up('ArrowRight')
    await expect(page.getByRole('radio', { name: /Sarlavha/ })).toBeChecked()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Video yuklash' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/app\/yangi\/reels\/sarlavha$/)
    // focus moves to the new page's heading, and the next Tab reaches the file picker
    await expect(page.getByRole('heading', { name: 'Videoni yuklang' })).toBeFocused()
    await page.keyboard.press('Tab') // the "single video / in parts" choice comes first
    await expect(page.getByRole('radio', { name: 'Bitta video' })).toBeFocused()
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => document.activeElement?.type)).toBe('file')
  })

  test('F02-E14 no horizontal scroll on the main screens', async ({ page, signIn }) => {
    await signIn({ credits: 100 })
    for (const p of ['/', '/kirish', '/app', '/app/yangi/reels', '/app/yangi/reels/sof', '/app/tarix', '/app/balans', '/app/profil']) {
      await page.goto(p)
      await page.waitForLoadState('networkidle')
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), p).toBe(false)
    }
  })
})
