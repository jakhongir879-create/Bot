// Copy of server/src/services/translit.js (same rules, keep both in sync; tested on the server).
// Uzbek Latin <-> Cyrillic for captions. Deterministic rules of the official alphabets (1995 Latin / Cyrillic).
// Words already in the target script pass through untouched (e.g. Russian words in Cyrillic).
const APOS = /[ʻʼ’‘`´]/g
const VOWELS_LAT = 'aeiouAEIOU'

function caseLike(src, out) {
  if (src === src.toUpperCase() && src !== src.toLowerCase()) return src.length > 1 ? out.toUpperCase() : out.charAt(0).toUpperCase() + out.slice(1)
  if (src.charAt(0) !== src.charAt(0).toLowerCase()) return out.charAt(0).toUpperCase() + out.slice(1)
  return out
}

const L2C = [
  // order matters: longest first
  ["o'", 'ў'], ["g'", 'ғ'], ["s'h", 'сҳ'], ['sh', 'ш'], ['ch', 'ч'], ['yo', 'ё'], ['yu', 'ю'], ['ya', 'я'], ['ye', 'е'],
  ['a', 'а'], ['b', 'б'], ['d', 'д'], ['f', 'ф'], ['g', 'г'], ['h', 'ҳ'], ['i', 'и'], ['j', 'ж'], ['k', 'к'], ['l', 'л'], ['m', 'м'],
  ['n', 'н'], ['o', 'о'], ['p', 'п'], ['q', 'қ'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['v', 'в'], ['x', 'х'], ['y', 'й'], ['z', 'з'], ['c', 'с'], ['w', 'в'],
]

export function latinToCyrillic(text) {
  const t = text.replace(APOS, "'")
  let out = ''
  for (let i = 0; i < t.length;) {
    const ch = t[i]
    if (!/[A-Za-z']/.test(ch)) { out += ch; i++; continue }
    const lower = t.slice(i, i + 3).toLowerCase()
    if (ch.toLowerCase() === 'e') { // э at the start of a word or after a vowel, else е
      const prev = t[i - 1]
      const start = !prev || !/[A-Za-z']/.test(prev) || VOWELS_LAT.includes(prev)
      out += caseLike(ch, start ? 'э' : 'е'); i++; continue
    }
    if (ch === "'") { // tutuq belgisi (ma'no) -> ъ; a lone quote stays
      out += /[A-Za-z]/.test(t[i - 1] ?? '') && /[A-Za-z]/.test(t[i + 1] ?? '') ? 'ъ' : "'"; i++; continue
    }
    const hit = L2C.find(([l]) => lower.startsWith(l))
    if (!hit) { out += ch; i++; continue }
    out += caseLike(t.slice(i, i + hit[0].length).replace("'", ''), hit[1])
    i += hit[0].length
  }
  return out
}

const C2L = {
  а: 'a', б: 'b', в: 'v', г: 'g', ғ: "g'", д: 'd', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', қ: 'q', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ў: "o'", ф: 'f', х: 'x', ҳ: 'h', ч: 'ch', ш: 'sh', щ: 'sh', ъ: "'", ь: '', ы: 'i', э: 'e',
  ю: 'yu', я: 'ya', ё: 'yo', ц: 's',
}
const VOWELS_CYR = 'аоуэиеёюяўАОУЭИЕЁЮЯЎ'
export function cyrillicToLatin(text) {
  let out = ''
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], lo = ch.toLowerCase()
    if (lo === 'е') { // ye at the start of a word or after a vowel, else e
      const prev = text[i - 1]
      const start = !prev || !/\p{L}/u.test(prev) || VOWELS_CYR.includes(prev) || prev === 'ъ' || prev === 'ь'
      out += caseLike(ch, start ? 'ye' : 'e'); continue
    }
    if (lo === 'ц') { // ts between vowels, s at the start (Uzbek spelling of loanwords)
      const prev = text[i - 1]
      out += caseLike(ch, prev && VOWELS_CYR.includes(prev) ? 'ts' : 's'); continue
    }
    const m = C2L[lo]
    out += m === undefined ? ch : caseLike(ch, m)
  }
  return out
}

/** Text as it should appear in captions for the chosen script.
 *  Latin (default) keeps the user's text exactly as written: never rewrite what they typed on purpose.
 *  Cyrillic converts Latin letters; anything already in Cyrillic stays. */
export function forScript(text, script) {
  return script === 'cyrillic' ? latinToCyrillic(text) : text
}
