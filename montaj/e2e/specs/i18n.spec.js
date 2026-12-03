import { test, expect, API } from '../fixtures.js'

// Latin words allowed on a Russian screen: brands, style names, formats, the test user's name and file names.
const ALLOWED = /^(Sozla|Telegram|YouTube|Instagram|TikTok|Shorts|Reels|reels|Payme|Click|Uzum|Sof|Sarlavha|Dars|Tushuntir|qadam|MP4|MOV|srt|B-roll|AI|Sinov|clip|UZ|RU|Ko'pchilik|reklamaga|sarflashdan|oldin|bitta|narsani|tekshirmaydi|Bugun|shu|xatoni|qanday|chetlab|o'tishni|ko'rsataman|Izohda|reja|deb|yozing|pul|ee|har|bir|so'z|KATTA|HOOK|qism|Mavzu)$/ // + caption samples on style cards: Uzbek on purpose
function leftovers(text) {
  return [...new Set((text.match(/[A-Za-z][A-Za-z'’]{3,}/g) ?? []).filter((w) => !ALLOWED.test(w)))]
}

test('Russian interface: no untranslated Uzbek on the main screens', async ({ page, signIn }) => {
  await signIn({ credits: 100 })
  await page.goto('/')
  await page.getByRole('button', { name: 'RU' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Вы говорите. Монтаж — за нами.')
  const screens = { '/': null, '/kirish': null, '/app': null, '/app/yangi/reels': null, '/app/yangi/reels/sof': null, '/app/tarix': null, '/app/balans': null, '/app/profil': null }
  for (const path of Object.keys(screens)) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    screens[path] = leftovers(await page.locator('body').innerText())
  }
  // the text screen and the finished screen
  await page.goto('/app/yangi/reels/sof')
  await page.locator('input[type=file]:not([data-ref])').setInputFiles('.tmp/clip.mp4')
  await page.waitForURL(/\/app\/montaj\//)
  await expect(page.getByRole('button', { name: 'Подтвердить и смонтировать' })).toBeVisible({ timeout: 60_000 })
  const id = page.url().split('/').pop()
  screens['S06'] = leftovers(await page.locator('body').innerText())
  await page.getByRole('button', { name: 'Подтвердить и смонтировать' }).click()
  await expect(page.getByRole('heading', { name: 'Видео готово' })).toBeVisible({ timeout: 90_000 })
  screens['S08'] = leftovers(await page.locator('body').innerText())
  for (const [path, words] of Object.entries(screens)) expect(words, `untranslated on ${path}`).toEqual([])
  expect(id).toBeTruthy()
})

test('Uzbek Cyrillic interface is generated; the choice is saved to the account', async ({ page, signIn, context }) => {
  await signIn()
  await page.goto('/app/profil')
  await page.getByRole('button', { name: 'ЎЗ' }).click()
  await expect(page.getByRole('heading', { name: 'Профил' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ҳисобни ўчириш' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'uz-Cyrl')
  await expect.poll(async () => (await (await page.request.get(`${API}/me`)).json()).language).toBe('uz_cyrl')
  // a fresh browser profile picks the language up from the account
  await page.evaluate(() => localStorage.clear())
  await page.goto('/app')
  await expect(page.getByRole('button', { name: 'Услубни танлаш' })).toBeVisible()
  // brand names stay Latin inside Cyrillic text
  await page.goto('/kirish')
  await expect(page.getByRole('button', { name: 'Telegram орқали кириш' })).toBeVisible()
})
