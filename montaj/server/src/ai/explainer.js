// "Explainer" style (like the client's reference reel): at the key moments of the talk the picture switches to
// a white card (the speaker in a round window, a big icon, a yellow label and a short headline), then back.
// plan() picks those moments from the transcript: Claude when AI_DRIVER=claude, otherwise simple rules.
import Anthropic from '@anthropic-ai/sdk'
import { ICONS } from '../render/icons.js'
const KEYWORDS = [
  [/pul|narx|so'm|daromad|foyda|to'lov|chegirma/i, 'wallet'], [/vaqt|soat|daqiqa|tez|kun/i, 'clock'], [/telefon|ilova|app/i, 'smartphone'],
  [/mijoz|odam|auditoriya|xaridor|jamoa/i, 'users'], [/savol|nega|qanday|nima/i, 'circle-help'], [/bot|ai|sun'iy|avtomat/i, 'bot'],
  [/video|reels|montaj|kontent/i, 'video'], [/g'oya|fikr|maslahat|sir/i, 'lightbulb'], [/maqsad|natija/i, 'target'], [/o'sish|ko'pay|sotuv/i, 'trending-up'],
  [/do'kon|savdo|buyurtma|xarid/i, 'shopping-cart'], [/xabar|yoz|chat|direkt/i, 'message-circle'], [/xato|ehtiyot|kafolat|xavfsiz/i, 'shield-check'],
  [/sovg'a|bonus|bepul/i, 'gift'], [/boshla|ishga tushir|start/i, 'rocket'],
]
const ORDW = "(birinchi|ikkinchi|uchinchi|to'rtinchi|beshinchi)(si)?"
const STEP = new RegExp(`\\b(${ORDW}|qadam|eng muhim|sir|xato|maslahat)\\b|\\d`, 'i')
const IS_STEP = new RegExp(`\\b(${ORDW}|qadam)\\b`, 'i')
const ORD = { birinchi: 1, ikkinchi: 2, uchinchi: 3, "to'rtinchi": 4, beshinchi: 5 }

/** Rules: moments with a step, a number or a key word; at most ~40 % of the talk, 1.5–5 s each, ≥6 s apart. */
export function planByRules(segments) {
  const kept = segments.filter((s) => !s.cut && s.end_ms > s.start_ms)
  const talk = kept.reduce((n, s) => n + (s.end_ms - s.start_ms), 0)
  const cards = []
  let used = 0, lastEnd = -Infinity, step = 0
  for (const s of kept) {
    if (!STEP.test(s.text) || s.start_ms - lastEnd < 6000 || used > talk * 0.4) continue
    const end = Math.min(s.end_ms, s.start_ms + 5000)
    if (end - s.start_ms < 1500) continue
    const ord = Object.entries(ORD).find(([w]) => new RegExp(`\\b${w}(si)?\\b`, 'i').test(s.text))?.[1]
    if (IS_STEP.test(s.text)) step = ord ?? step + 1
    const label = IS_STEP.test(s.text) ? `${step}-qadam` : /xato/i.test(s.text) ? 'Xato' : /sir|muhim/i.test(s.text) ? 'Muhim' : (s.text.match(/\d[\d\s]*%?/)?.[0].trim() ?? 'Muhim')
    const icon = KEYWORDS.find(([re]) => re.test(s.text))?.[1] ?? 'sparkles'
    // "Birinchi qadam: X" / "Ikkinchisi, X" -> "X" (the label already says the step)
    const headline = s.text.replace(/^[\s,.-]*(birinchi|ikkinchi|uchinchi|to'rtinchi|beshinchi)(si)?(\s+qadam)?[:,]?\s*/i, '').replace(/^qadam[:,]?\s*/i, '')
      .split(/\s+/).slice(0, 6).join(' ').replace(/[,.;:!?]+$/, '')
    cards.push({ start_ms: s.start_ms, end_ms: end, label, headline, icon })
    used += end - s.start_ms; lastEnd = end
  }
  return cards
}

async function planByClaude(segments) {
  const kept = segments.map((s, i) => ({ i, s })).filter(({ s }) => !s.cut)
  const client = new Anthropic()
  const r = await client.beta.messages.create({
    model: 'claude-opus-5-5', max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'low', format: { type: 'json_schema', schema: {
      type: 'object', additionalProperties: false, required: ['cards'], properties: { cards: { type: 'array', items: {
        type: 'object', additionalProperties: false, required: ['segment', 'label', 'headline', 'icon'],
        properties: { segment: { type: 'integer' }, label: { type: 'string' }, headline: { type: 'string' }, icon: { type: 'string', enum: ICONS } } } } } } } },
    system: `You edit Uzbek talking-head reels in an explainer style: at the key moments (steps, numbers, the main idea, a warning) the picture switches to a white card with an icon,
a short yellow label (2 words max, e.g. "1-qadam", "Muhim", "50%") and a headline of at most 6 words taken from what is said. Pick 3–6 moments, never two within 6 seconds,
covering at most 40% of the talk. Use only words the speaker says; do not add facts. Write in Uzbek Latin.`,
    messages: [{ role: 'user', content: kept.map(({ i, s }) => `[${i}] ${(s.start_ms / 1000).toFixed(1)}s: ${s.text}`).join('\n') }],
  })
  if (r.stop_reason === 'refusal') return planByRules(segments)
  const { cards } = JSON.parse(r.content.filter((b) => b.type === 'text').map((b) => b.text).join(''))
  // the spacing rule is enforced here, not trusted to the model: cards in time order, at least 6 s apart
  let lastEnd = -Infinity
  return cards.filter((c) => segments[c.segment] && !segments[c.segment].cut)
    .map((c) => {
      const s = segments[c.segment]
      return { start_ms: s.start_ms, end_ms: Math.min(s.end_ms, s.start_ms + 5000), label: c.label.slice(0, 24), headline: c.headline.slice(0, 60), icon: ICONS.includes(c.icon) ? c.icon : 'sparkles' }
    })
    .sort((a, b) => a.start_ms - b.start_ms)
    .filter((c) => { if (c.start_ms - lastEnd < 6000) return false; lastEnd = c.end_ms; return true })
}

export async function planCards(segments) {
  const { config } = await import('../config.js') // read when used: the rules need no environment (unit tests)
  if (config.AI_DRIVER !== 'claude') return planByRules(segments)
  try { return await planByClaude(segments) } catch (e) { console.error('[explainer] rules instead:', e.message); return planByRules(segments) }
}
