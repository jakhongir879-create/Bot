import { test, expect, API, uploadAndWaitForText } from '../fixtures.js'

test('SMM: connect Instagram, finished video -> post draft -> edit caption -> publish now -> published', async ({ page, signIn, a11y }) => {
  test.setTimeout(240_000)
  await signIn({ credits: 100 })
  // connect (fake driver: the OAuth round trip comes straight back to /app/smm?ig=ok)
  await page.goto('/app/smm')
  await expect(page.getByRole('heading', { name: 'SMM' })).toBeVisible()
  await page.getByRole('button', { name: 'Ulash' }).click()
  await expect(page.getByText('Instagram ulandi')).toBeVisible()
  await expect(page.getByText('@sinov_sahifa')).toBeVisible()
  // weekly slots
  await page.getByRole('button', { name: 'Dush, Chor, Jum 19:00' }).click()
  await expect(page.getByText('Chor 19:00')).toBeVisible()
  await a11y('SMM')
  // a finished montage
  await uploadAndWaitForText(page)
  await page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' }).click()
  await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 90_000 })
  await page.getByRole('button', { name: 'Instagramga chiqarish' }).click()
  await expect(page).toHaveURL(/\/app\/smm\?post=/)
  const box = page.getByRole('textbox', { name: 'Post matni' })
  await box.fill('Yangi video! #sozla')
  await page.getByRole('button', { name: 'Hozir chiqarish' }).click()
  await expect(page.getByText('Navbatda')).toBeVisible()
  const posts = await (await page.request.get(`${API}/posts`)).json()
  expect(posts[0].caption).toBe('Yangi video! #sozla')
  // the worker publishes due posts every minute
  await expect.poll(async () => (await (await page.request.get(`${API}/posts`)).json())[0].status, { timeout: 100_000, intervals: [3000] }).toBe('published')
  await page.reload()
  await expect(page.getByRole('link', { name: 'Instagramda ochish' })).toBeVisible()
})

test('SMM: carousel from a title and points -> slides shown -> queued by the weekly plan', async ({ page, signIn, a11y }) => {
  test.setTimeout(120_000)
  await signIn({ credits: 100 })
  await page.goto('/app/smm')
  await page.getByRole('button', { name: 'Ulash' }).click()
  await expect(page.getByText('Instagram ulandi')).toBeVisible()
  await page.getByRole('button', { name: 'Har kuni 19:00' }).click()
  await page.getByRole('textbox', { name: 'Sarlavha (muqova)' }).fill('Bot biznesga nima beradi')
  await page.getByRole('textbox', { name: '1-band sarlavhasi' }).fill('24/7 javob')
  await page.getByRole('textbox', { name: '1-band matni' }).fill('Kechasi ham mijoz kutib qolmaydi')
  await page.getByRole('textbox', { name: '2-band sarlavhasi' }).fill('Katalog va narxlar')
  await page.getByRole('button', { name: 'Slaydlarni yaratish' }).click()
  await expect(page.locator('img[src*="slide-"]')).toHaveCount(4, { timeout: 30_000 }) // cover + 2 points + CTA
  await a11y('SMM carousel')
  await page.getByRole('button', { name: "Tasdiqlash: jadval bo'yicha" }).first().click()
  await expect(page.getByText('Navbatda')).toBeVisible()
  const p = (await (await page.request.get(`${API}/posts`)).json())[0]
  expect(p.kind).toBe('carousel'); expect(p.status).toBe('scheduled')
  const at = new Date(p.scheduledAt)
  expect([(at.getUTCHours() + 5) % 24, at.getUTCMinutes()]).toEqual([19, 0])
})
