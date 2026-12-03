// Interface languages. Keys are the Uzbek (Latin) source strings, so untranslated text falls back to Uzbek.
//   uz       source text
//   uz_cyrl  generated from uz with the tested transliteration (brand names stay Latin)
//   ru       hand-written dictionary (ru.js)
import { createContext, useContext, useMemo, useState, useCallback } from 'react'
import { latinToCyrillic } from '../lib/translit.js'
import RU from './ru.js'

export const LANGS = [['uz', 'UZ', 'uz'], ['uz_cyrl', 'ЎЗ', 'uz-Cyrl'], ['ru', 'RU', 'ru']] // [code, label, html lang]
const KEY = 'sozla.lang'
const SOURCE = 'sozla.lang.source' // 'user' = picked on this device; 'account' = copied from the account
const KEEP = /(Sozla|Telegram|YouTube|Instagram|TikTok|Shorts|Reels|reels|Payme|Click|Uzum|MP4|MOV|AI|B-roll|\.srt|Mini App|STIR|YATT|MChJ)/

function toCyrl(text) {
  return text.split(KEEP).map((part, i) => (i % 2 ? part : latinToCyrillic(part))).join('')
}
const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : s)

export function translate(lang, key, vars) {
  if (lang === 'ru') {
    if (import.meta.env.DEV && !(key in RU)) console.warn('[i18n] ru missing:', key)
    return fill(RU[key] ?? key, vars)
  }
  if (lang === 'uz_cyrl') return toCyrl(fill(key, vars))
  return fill(key, vars)
}

const Ctx = createContext({ lang: 'uz', setLang: () => {}, t: (k, v) => fill(k, v) })

function saved() {
  try {
    const v = localStorage.getItem(KEY)
    return LANGS.some(([c]) => c === v) ? v : null
  } catch { return null } // storage blocked
}
function initial() {
  const v = saved()
  if (v) return v
  const tg = window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code
  const nav = tg || navigator.language || ''
  return nav.startsWith('ru') ? 'ru' : 'uz'
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(initial)
  // explicit = the person picked a language on this device; it then wins over the account's saved one
  const [explicit, setExplicit] = useState(() => { try { return saved() !== null && localStorage.getItem(SOURCE) !== 'account' } catch { return false } })
  const setLang = useCallback((l, { source = 'user' } = {}) => {
    setLangState(l)
    setExplicit(source === 'user')
    try { localStorage.setItem(KEY, l); localStorage.setItem(SOURCE, source) } catch { /* ignore */ }
  }, [])
  document.documentElement.lang = LANGS.find(([c]) => c === lang)?.[2] ?? 'uz'
  const value = useMemo(() => ({ lang, setLang, explicit, t: (k, v) => translate(lang, k, v) }), [lang, setLang, explicit])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useI18n = () => useContext(Ctx)
export const useT = () => useContext(Ctx).t

/** A server/API error in the user's language (by error code), falling back to its own message. */
const ERRORS = {
  no_credits: 'Kredit yetarli emas', limit_active: 'Bir vaqtda 3 tagacha montaj. Birortasi tugashini kuting.',
  limit_day: 'Bir kunda 20 tagacha video. Ertaga davom eting.', trial_used: 'Sinov montaji har hisobga bir marta beriladi',
  trial_pending: 'Sinov to\'lovi allaqachon boshlangan. Avvalgi to\'lovni yakunlang.', network: 'Internet aloqasi yo\'q. Qayta urinib ko\'ring.',
  aborted: 'Yuklash bekor qilindi.', upload: 'Yuklashda xato', not_found: 'Topilmadi', unauthorized: 'Avval tizimga kiring',
  too_large: 'Fayl 500 MB dan katta', bad_type: 'Faqat MP4/MOV video yoki ovozli xabar',
}
export function errText(t, e) {
  if (e?.code === 'network' && /uzildi/.test(e.message ?? '')) return t('Yuklash uzildi. Internetni tekshiring.')
  return ERRORS[e?.code] ? t(ERRORS[e.code]) : e?.message ? t(e.message) : t('Xato yuz berdi')
}

/** A translated sentence with React elements in it: rich(t('Read {terms}.'), { terms: <Link/> }). */
export function rich(text, elements) {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part)
    return m && elements[m[1]] ? <span key={i}>{elements[m[1]]}</span> : part
  })
}
