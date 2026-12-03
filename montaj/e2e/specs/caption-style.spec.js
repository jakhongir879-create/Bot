import { test, expect, API, uploadAndWaitForText } from '../fixtures.js'

test('caption look: pick a look, position and size; saved, kept on reload, rendered', async ({ page, signIn, a11y }) => {
  await signIn({ credits: 100 })
  await uploadAndWaitForText(page)
  const id = page.url().split('/').pop()
  await page.getByRole('radio', { name: 'Qora fon' }).click()
  await page.getByRole('radio', { name: 'Tepada' }).click()
  await page.getByRole('radio', { name: 'Katta', exact: true }).click()
  await a11y('S06 caption look')
  await expect.poll(async () => (await (await page.request.get(`${API}/montages/${id}`)).json()).caption)
    .toEqual({ look: 'blok', pos: 'tepa', size: 'l' })
  await page.reload()
  await expect(page.getByRole('radio', { name: 'Qora fon' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('radio', { name: 'Tepada' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Tasdiqlash va montaj qilish' }).click()
  await expect(page.getByRole('heading', { name: 'Video tayyor' })).toBeVisible({ timeout: 90_000 })
})
