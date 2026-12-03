import { test, expect, API } from '../fixtures.js'

test('S01/S02 landing and sign-in pass axe', async ({ page, a11y }) => {
  await page.goto('/')
  await a11y('S01')
  await page.goto('/kirish')
  await a11y('S02')
})

test('A-H1 language is saved', async ({ page, signIn, a11y }) => {
  await signIn()
  await page.goto('/app/profil')
  await a11y('S18')
  await page.getByRole('button', { name: 'RU' }).click()
  await expect(page.getByRole('button', { name: 'RU' })).toHaveAttribute('aria-pressed', 'true')
  expect((await (await page.request.get(`${API}/me`)).json()).language).toBe('ru')
})

test('A-H2 delete account signs out and removes the data', async ({ page, signIn }) => {
  await signIn({ credits: 100 })
  await page.goto('/app/profil')
  await page.getByRole('button', { name: 'Hisobni o\'chirish' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.getByRole('button', { name: 'Ha, o\'chirish' }).click()
  await expect(page).toHaveURL(/\/$/)
  expect(await (await page.request.get(`${API}/me`)).json()).toBeNull()
  await page.goto('/app')
  await expect(page).toHaveURL(/\/kirish/)
})

test('every link and button has a name (logo, header, tab bar)', async ({ page, signIn }) => {
  await signIn()
  await page.goto('/app')
  await expect(page.getByRole('link', { name: 'Sozla', exact: true })).toBeVisible()
  const nameless = await page.evaluate(() => [...document.querySelectorAll('a,button')]
    .filter((el) => el.offsetParent !== null && !(el.getAttribute('aria-label') || el.textContent.trim())).map((el) => el.outerHTML.slice(0, 80)))
  expect(nameless).toEqual([])
})

test('legal pages exist and are linked from the landing page', async ({ page, a11y }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Ommaviy oferta' }).click()
  await expect(page.getByRole('heading', { name: /ommaviy oferta/ })).toBeVisible()
  await a11y('oferta')
  await page.goto('/')
  await page.getByRole('link', { name: 'Maxfiylik siyosati' }).click()
  await expect(page.getByRole('heading', { name: /maxfiylik siyosati/ })).toBeVisible()
  await a11y('maxfiylik')
})
